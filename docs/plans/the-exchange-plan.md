# The Exchange — implementation plan

Executes [the-exchange-requirements](../requirements/the-exchange-requirements.md) (agreed
2026-11-29). **Kind:** feature. **Lead end:** kernel. Every player gets a **line**: one object that
hosts their apps and holds their aether credentials, reached through any working carrier they bear,
filed in a register the Exchange keeps. Installing becomes a purchase. The five shipped apps, the
three credential kinds, the TPA and Goodkin's bank app are the consumers proved in this build.
Seeding design: [aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12; the reuse
ledger is § 12.10 and every row of it is accounted for under *New substrate*.

Paths below are relative to `packages/server/src/mud/` unless they start `packages/` or `docs/`.

> ⚠ **Re-planned in place, 2026-11-29 — read the section *W9 — the line is the character's* first.**
> The owner's review rejected two premises of W1–W7: a separate line object with its own
> persistence path, and the carrier rule implemented as what the `~person` pool contains. The
> sections below describe what is **built** (W1–W7); W9 says what changes, what retires, and
> which decisions are superseded. "One object that hosts their apps" in the paragraph above is
> the superseded shape: the line is the character's own state.

---

## Grounding

Verified by opening the files, 2026-11-29, branch `reqs/the-exchange`.

**Apps and hosts**

- `platform/idea/App.ts:25` — `App = AetherHostedMixin(Idea)`, no state. Subclasses:
  `platform/idea/WalletApp.ts` (`CredentialWalletMixin(App)`, kinds payment · travel · key, self
  verbs `pay` + `wallet`), `platform/idea/ForumsApp.ts` (`ForumsMixin(App)`),
  `platform/idea/BroadcastApp.ts` (self `rodney` + `program`), `CalendarApp`
  (`lib/calendar/CalendarApp.ts`, self `calendar`). Messages is a bare row on `App` with no verbs.
  Rows: `packages/content/platform/content/platform/idea/app/{messages,wallet,calendar,forums,broadcast}.yaml`.
- `lib/augmentation/AetherHost.ts:124–292` — `AetherHostMixin`: live `_hostedApps` (owned),
  persisted `installedApps`, authored `manifestsAs`, `hostApp`/`unhostApp` (sealed), `installApp`,
  `uninstallApp`, `hasApp`, `availableApps`, `installByKey`, `appNamed`, the `~apps` relation, and
  an `environment` contribution of `apps.yaml`. Composers: `Avatar` (`lib/character/Avatar.ts:198`),
  `Phone` (`platform/thing/Phone.ts:52`), `AetherImplant` (and `Headset` through it).
- `lib/augmentation/AetherHosted.ts` — `getHost`, `getAppName`, `whereFor(viewer)` (*on your
  phone*), must-be-hosted cleanup.
- `ForumsMixin.getOperator` (`lib/forum/Forums.ts:64`) and `CalendarAppMixin.getOperator`
  (`lib/calendar/CalendarApp.ts:46`) both return `getHost()` and assume the host is the person.
- `Avatar.installDefaultLoadout` (`Avatar.ts:1466–1546`): the guest implant; Messages on the person
  only when `isOwnAetherHost()`; Forums, Wallet (payment links rebuilt from
  `BankingApi.accountIdsOf`), Calendar.
- Carrier rows carrying `installedApps: [/platform/idea/app/messages]`:
  `packages/content/generic-objects/content/stuff/thing/AetherImplant.yaml:12`,
  `gear/headset.yaml:20`, `gear/aevex-meridian.yaml:22`, `gear/hollis-pal.yaml:26`.
- Hosted apps are session-scoped and not snapshotted (`docs/subsystems/persistence.md:1027`). So
  TPA clearance and keychain entries are lost at every restart today.

**How app verbs reach a person**

- Person-hosted: `applyHostedAppDeltaImpl` (`platform/idea/api/CommandLogic.ts:5173`) pushes
  `(app, 'self', defs)`; `CommandGiver._seedHostedAppSources` (`lib/command/CommandGiver.ts:862`)
  reseeds.
- Device-hosted: `lendHostedApps` (`CommandLogic.ts:5151`), called from the containment delta
  (`:4891` unlend, `:4947` lend) and from `applyHostedAppDeltaImpl`, pushes the app's `self` defs
  onto every command giver in the device's container chain, bucket `environment`.
- Refusal: `lentDeviceRefusal` (`CommandGiver.ts:648`) reads `host.conferralRefusal()` and maps
  it through `DEVICE_REFUSAL_ROWS` (`:632`); the dispatcher pass-over is `:1479–1497`. The rows
  `packages/content/platform/content/reasons/aether-{none,packed,off,dead,not-yours,no-messages}.yaml`
  say *"Your phone is …"* and take only `kept` and `cap`.
- `Phone.decideRefusal` (`Phone.ts:166`): not-borne · off · packed (unless hand or ready) · dead ·
  not-yours. `AugmentMixin.conferralRefusal` (`lib/augmentation/Augment.ts:47`) defaults `null`.

**Comms**

- `CommsMixin` (`lib/comms/Comms.ts`, composed only on `Avatar`, `Avatar.ts:197`) contributes
  `dm`, `reply`, `broadcast`, `chat` as `self` verbs (`:219`). `aetherHostNow()` (`:559`) returns
  the **first** working borne augment that confers `AetherMixin`, else the body tuned by nature;
  `sendRefusal` (`:545`), `receptionRefusal` (`:435`) and `spendOnHost` (`:478`) all read that one
  host. `borneAugments()` (`:583`) finds carried devices only through their `environment` verbs on
  the recency stack.

**Credentials**

- `lib/credential/Credential.ts` — `CredentialKind = 'payment' | 'travel' | 'key'`, a closed
  union with a `switch` in `mint`/`fromData`. `TravelCredential` has no expiry.
  `CredentialWalletMixin` (`lib/credential/CredentialWallet.ts:59`) holds `credentials`
  (`persistent`, `runtimeState`), kinds from the composer's `static defaultCredentialKinds`.
- The `~person` / `~reachable` pools include a person's hosted apps
  (`platform/idea/api/PerceptionLogic.ts:1821–1830`, `pushHosted`). Consumers scan the pool for a
  `CredentialWallet`: `reachableCredential` (`platform/idea/api/BankingLogic.ts:1321`),
  `Lock.opensFor` (`lib/lock/Lock.ts:92`), `addToKeychain` (`Lock.ts:176`), `FastTravel.ride`'s
  instrument gate (`packages/content/tpa/src/lib/FastTravel.ts:604`).
- Read straight off `getHostedApps()`: `FastTravel.registerFor` (`:298`), `renderDepartures`
  (`:520`), `ride`'s clearance (`:622`), `TeleportController.ts:446`.
- `Lock.issueKeyTo` (`Lock.ts:124`) writes a keychain entry and mints a brass `Key`. Every shipped
  lock is `pin-tumbler`.
- `TravelCard` (`packages/content/tpa/src/thing/TravelCard.ts`) =
  `RelatingMixin(CredentialWalletMixin(Good))`, kinds `['travel']`, with a `~nodes` relation.
- The fare settles credential-first, then cash (`FastTravel.ts:946–962`), through
  `BankingApi.settle(Charge{payeeAccountId, splits})` (`api/banking.ts:496`,
  `lib/banking/Charge.ts`).

**The store and `apps`**

- `platform/idea/AppStore.ts` — a `DocumentCatalogue` of kind `app-listing`
  (`packages/content/platform/content/kinds/app-listing.yaml`: `shipped: {dir: apps}`,
  `catalogued`, `keyworded: {unique: true}`); `parse` reads only `app`. Reached as
  `TemplateApi.appStore()` (`api/template.ts:326`). Listings: `content/apps/{messages,broadcast}.yaml`.
- `packages/content/platform/content/platform/cmd/device/apps.yaml` — `apps [on <device>]`,
  `install <app> [on <device>]`, `uninstall <app> [on <device>]`. Controllers
  `platform/idea/cmd/device/Apps{ControllerBase,List,Install,Uninstall}Controller.ts`.

**The TPA pack, as the shape to copy**

- `packages/content/tpa/pack.yaml` (root `/system/tpa`, group `tpa` owned by office
  `prime-minister`, title extent `/system/tpa`); `content/system/tpa/idea/teleport-authority.yaml`
  (a `/platform/idea/Business`, `appointingAuthority: {kind: committee, parcel: /system/tpa}`,
  `banksAt: goodkin`); `content/settings/fasttravel.yaml` (`fasttravel.tpaBusinessPath`, the fee
  base and rate); the key constants in `lib/config/AppSettings.ts:488–495`. The kernel meets the
  pack over `TravelNodeMixin` (`lib/travel/TravelNode.ts`).
- The network fee is `min(fee, base + floor(fee × rate))` (`FastTravel.ts:888–892`).

**Banking verbs**

- `BankControllerBase.execute` (`platform/idea/cmd/banking/BankControllerBase.ts:44`) calls
  `resolveBank` (`BankingControllerBase.ts:145`: the command source if it is a bank, else a peer)
  and says *"There's no bank here."* `BankStatementController` and `BankTransferController` use
  the bank object only for `bank.getBank()` (the institution key) through `accountHere` (`:65`).
- `BankingApi.branchOf(key)` finds a **live** branch by a world search (`BankingLogic.ts:349`); it
  is `null` when the counter's room is not loaded.
- `packages/content/corpo-goodkin` ships corpo and brand rows only: no `src/`, no `content/apps/`.
  Its counter row is in the terminus pack, which depends on `corpo-goodkin` (never the reverse).

**`which`**

- `whichSources` (`CommandLogic.ts:2800`) walks `getAffordances()`; an `AetherHosted` source is a
  group of its own. `whichSourceOf` (`:2765`) names it *your wallet* / *the broadcast app* plus
  `whereFor`. Types in `packages/types/src/index.ts`; the card is
  `packages/client/src/components/cards/WhichBody.tsx`.

**Persistence and documents**

- `lint:instanceable` invariant 15: a class that keeps a `holder_snapshots` record composes
  `ContainerMixin` or is a body on the gate's roster (`docs/subsystems/persistence.md` § *Who keeps
  what*). An incorporeal `Idea` cannot be a `PersistableMixin` host.
- `ShadeAvatar` (`platform/agent/ShadeAvatar.ts`) never persists (`shouldPersist() → false`) and
  returns the player's real `getIdentityPath()`.
- The register transport: `lib/document/Registrar.ts` + `DocumentApi.saveToRegister`
  (`api/document.ts:307`, `platform/idea/api/DocumentLogic.ts:815`). A register may own only a
  prefix of its own template path and file one kind declared `filed: register`. Consumer:
  `platform/idea/ShipRegister.ts`.
- A document kind is declared at `content/kinds/<kind>.yaml`; the `secret` trait keeps a document
  out of every listing and the CMS tree (`docs/subsystems/document-store.md` § *Kinds are declared*).

**Test seams**

- `TestHarnessLogic.stage` (`platform/idea/api/TestHarnessLogic.ts:758`) calls `set*`/`add*`
  methods on `#<stuffId>` or a singleton path. That covers every state this build must stage.
- `packages/content/test-fixtures` (`testOnly`, root `/world/testbed`) has a bank counter
  (`testbed-bank`) and a works Business; it has no `src/` and no TPA terminal.
- `packages/wire/tests/aether-devices.dirty.wire.test.ts` already names shipped content, so it is
  already counted by `lint:wire-content`.
- `scripts/check-data-ideas.ts:102` — `DATA_IDEAS_CEILING = 10`, with `App`, `WalletApp` and
  `BroadcastApp` counted as data-only Ideas.

---

## ⭐⭐ New substrate

> ⚠ W9 supersedes N1, N5, N6, N8 and N17's `floorApps`, and adds N20–N23 — see *W9 substrate*.

| # | item | ledger row (§ 12.10) or *genuinely new* |
|---|---|---|
| N1 | `AetherLine` — kernel class, `platform/idea/AetherLine.ts`, `CredentialWalletMixin(AetherHostMixin(Idea))`, and one row `/platform/idea/line` | *where apps live* + *credentials*: reuses both mixins unchanged in concept; the class is the one host they now compose on |
| N2 | `HasLineMixin` — `lib/augmentation/HasLine.ts`, on `Avatar` | *where apps live* (the person half) + *who holds credentials*. It takes `AetherHostMixin`'s place in `Avatar`'s chain |
| N3 | `LineCarrierMixin` — `lib/augmentation/LineCarrier.ts`, on `Phone`, `AetherImplant`, `TravelCard` | *a carrier*: reuses `conferralRefusal`, `manifestsAs` (moved here from `AetherHostMixin`) |
| N4 | `LineReach` — value class, `lib/augmentation/LineReach.ts` | *`which`* + *lending an app's verbs*: § 12.6 asks for it by name (*"the 'through' attribution … is a runtime record for the plan"*). **Genuinely new**; searched `lib/augmentation`, `lib/comms`, `lib/command` for an existing record of which device reached a person: only `aetherHostNow`'s one-host answer, which it replaces |
| N5 | `LineKeeperMixin` — kernel protocol, `lib/augmentation/LineKeeper.ts` | *a system pack shaped like the TPA*: the `TravelNodeMixin` shape. One implementer by design (see P1) |
| N6 | `ExchangeWorks` — pack class, `packages/content/exchange/src/idea/ExchangeWorks.ts`, `LineKeeperMixin(RegistrarMixin(Idea))` | *the works' state* (**genuinely new**, one boolean) + *a system pack*; filing reuses `RegistrarMixin` |
| N7 | the `exchange` pack, root `/system/exchange`, with a `/platform/idea/Business` row | *a system pack shaped like the TPA*: reuse |
| N8 | document kind `line` (`filed: register`, `secret`) | *persistence of hosted apps*: reuses the register transport. The kind is new; searched `content/kinds/` for a per-person account document: `map` is the nearest (per player, under `/home/<key>`), and is in the wrong extent (D1) |
| N9 | `LicenseCredential`, credential kind `license` | *a license with a term*: **genuinely new** (the ledger says so). It is a fourth record in the existing `Credential` family, not a new store |
| N10 | `app-listing` fields `price`, `license`, `termDays`, `publisher` | *the store*: reuse, four fields |
| N11 | `MessagesApp` — `platform/idea/MessagesApp.ts` | *comms verbs* + *an app*: the class declares `dm`, `reply`, `chat`, `broadcast` |
| N12 | `BankApp` — `platform/idea/BankApp.ts`, authored `bank` key | *Goodkin's app*: one kernel class so a bank's app is a row |
| N13 | `BankingApi.bankFor(word?)` → `BankingLogic` | *Goodkin's app*: generalizes `resolveBank`, which it replaces |
| N14 | `Charge.reader` (optional) | *settling a purchase* / *the travel card*: one field so a card-only fare can read the line |
| N15 | settings `exchange.worksPath`, `exchange.cutBase`, `exchange.cutRate`, `exchange.royaltyRate` | *settling a purchase*: the TPA's `fasttravel.*` shape |
| N16 | reason rows `line-card-only`, `works-down`, `license-lapsed`, `app-floor`, `app-unaffordable`, `no-exchange`, `bank-which`, `travel-no-carrier` | *lending an app's verbs*: new rows on the existing reasons mechanism; the five `aether-*` device rows are reworded, not duplicated |
| N17 | authored fields: `floorApps` on the line row; `ridesField` on an `App` row | *the works' state* and the floor |
| N18 | view surface: `apps install --yes`; `bank … at <bank>` | command layer, below |
| N19 | `WhichAnswer.line` and `WhichAnswer.carries` | *`which`*: the "through" section |

No new Api, no new logic singleton, no new Mongo collection, no new module category, no new
exported helper, no new verb, no new hook surface beyond the two protocol mixins.

---

## ⭐⭐⭐ The surface, by kind

> ⚠ W9 retires `AetherLine`, `LineKeeper`'s register members, `getLine`, `lineShownTo`,
> `getAppUser`/`setAppUser` and the `line` kind, and renames `LineKeeperMixin` — see *W9 surface
> changes* and *W9 retired list*.

### Api statics

| static | on | not P1 / P12 / P13 because |
|---|---|---|
| `BankingApi.bankFor(word?: string): Promise<BankAnswer>` — actor from context. `BankAnswer = {ok: true, bank: string, counter: (Stuff & Bank) \| null} \| {ok: false, reason: 'no-bank-here' \| 'bank-which' \| 'bank-unknown', facts}` | `api/banking.ts` → `BankingLogic` | It **replaces** `BankingControllerBase.resolveBank` (deleted), so it is one decision moved onto the model, not a second door. It joins a room's counter with the line's bank apps, which is orchestration across objects, so an Api static is the right home. No world-object first parameter (`lint:object-verbs`) |

No new Api class.

### Mixin methods

**`HasLineMixin`** (new; host: `Avatar`, so `PrimaryAvatar`, `ShadeAvatar` and the sandbox bodies;
never an NPC). Header sentence: *this person has a line and reaches it through what they bear.*

| member | says |
|---|---|
| `getLine(): (Stuff & AetherHost & CredentialWallet) \| null` | the live line; an issuer writes here with no carrier needed |
| `openLine(): Promise<void>` | stands the line up at `onCreate` (D2) |
| `lineKey(): string \| null` — `@hook` | the register key: the identity path's last segment; `null` for a guest (a session line). Sandbox bodies override to `null` (Risks R4) |
| `lineReach(reader?: Stuff \| null): LineReach` | ⭐ the through record |
| `lineShownTo(reader: Stuff \| null): (Stuff & AetherHost & CredentialWallet) \| null` | the line when `lineReach(reader).ok()`, else `null` — what a credential reader calls |
| `appRefusal(app: Stuff & AetherHosted): Refusal \| null` | why this app's verb will not run now: reach, then the line's own answer (works, license) |
| `tunedByNature(): boolean` | `AetherMixin` active with no working borne tuner (takes over `Comms.isOwnAetherHost`) |
| `getCarriers(): readonly (Stuff & LineCarrier)[]` | what is borne, working or not |
| `_gainCarrier(c)` / `_loseCarrier(c)` — `@internal`, `FromModule('/api/command#CommandApi')` | kept by the containment delta |
| `static commandContributions.self = ['platform/cmd/device/apps.yaml']` | `apps` is the person's verb now |

**`LineCarrierMixin`** (new; hosts: `Phone`, `AetherImplant` → `Headset`, `TravelCard`). Header:
*borne by a person, this thing shows their line.*

| member | says |
|---|---|
| `manifestsAs: 'known' \| 'read' \| 'none'` — authored, `getManifestsAs()` | how what arrives shows to the bearer; `none` is the card (it shows the bearer nothing). Moved from `AetherHostMixin` |
| `lineRefusalFor(bearer: Stuff, reader: Stuff \| null): CarrierRefusal \| null` — `@hook` | `reader === null` is the bearer's own use (apps, `dm`); a reader is an institution's terminal, lock or till. Default: `null` unless `manifestsAs === 'none'` and there is no reader, which answers `'card-only'`. `Phone` answers from `conferralRefusal()`; `TravelCard` answers `null` only when `MixinApi.isTravelNode(reader)` |

`CarrierRefusal = AugmentRefusal | 'card-only'`.

**`LineKeeperMixin`** (new protocol; implementer: `ExchangeWorks`; asker: `AetherLine`).

| member | says |
|---|---|
| `readLine(key): Promise<LineRecord \| null>` | the filed record |
| `fileLine(key, record): Promise<void>` | files it (the register is the caller, as the transport demands) |
| `closeLine(key): Promise<void>` | deletes it (account deletion) |
| `worksRefusal(): Refusal \| null` | `works-down`, or `null` |
| `sell(sale: AppSale): Promise<SettlementReceipt>` | the three-way split and the settle (D6) |

**`AetherHostMixin`** (existing; host set after this build: `AetherLine` only).

| change | |
|---|---|
| + `getAppUser(): Stuff \| null` / `setAppUser(person)` | whose command line this host's apps give verbs to. On this mixin because `hostApp` already *"notifies command routing"*; it now needs to know whom |
| − `manifestsAs`, `getManifestsAs` | moved to `LineCarrierMixin` |
| − `static commandContributions.environment` (`apps.yaml`) | `apps` is `HasLineMixin`'s |
| − `availableApps`, `installByKey` | folded into `AetherLine.quoteInstall` / `install` |

**`AetherLine`** (new class; methods of its own).

| member | says |
|---|---|
| `quoteInstall(path): Promise<InstallQuote \| Refusal>` | pure read: already installed · free · license held · price due. Refuses `app-unaffordable` (`BankingApi.canSettle`) and `no-exchange` here, before any money |
| `install(path, quote): Promise<InstallDone \| Refusal>` | settle (when a price is due) → license → `installApp` → `keep` |
| `uninstall(key): UninstallDone \| Refusal` | refuses a floor app (`app-floor`); the license stays |
| `appRefusal(app): Refusal \| null` | works (unless the app `ridesField()`), then `license-lapsed` |
| `renewDue(): Promise<void>` | D6 — one renewal attempt per due subscription, told to the person |
| `setLicenseTerm(key, paidThroughS)` | plain setter (the stage seam for a lapse) |
| `keep(): Promise<void>` | files the record through the keeper; skips a session line; a failed write is a `persistence` diagnostic, never silent |
| `storeView(): Promise<StoreView>` | what `apps` prints: installed apps with their state, offered listings with price and license |

**`AetherHostedMixin`** (existing; hosts: every app).

| change | |
|---|---|
| + `ridesField(): boolean`, authored `ridesField` | Messages rides the field and never consults the works (§ 12.5) |
| `whereFor(viewer)` rewritten | *on your line, through your Hollis Pal* · *…through your Hollis Pal and your implant* · *on your line, by nature*. The device wording is deleted |

**`CommsMixin`** (existing; host: `Avatar`): `aetherHostNow`, `isOwnAetherHost`, `spendOnHost`'s
one-host read and the `self` verb list are retired (below). `sendRefusal`, `receptionRefusal`,
`aetherWord` and the spend read `lineReach(null)`.

### Protocols

| protocol | implements | asks |
|---|---|---|
| `LineCarrier` | `Phone`, `AetherImplant`, `TravelCard` | `HasLineMixin.lineReach` only |
| `LineKeeper` | `ExchangeWorks` (pack) | `AetherLine` only, found through the setting `exchange.worksPath` |
| `AetherHost` | `AetherLine` | command routing, the apps' own mixins |

### Value classes

| class | concept | built by |
|---|---|---|
| `LineReach` | how a person's line reaches them right now, for one reader: `line`, `through` (working carriers), `byNature`, `blocked` (`{carrier, why}`) | `HasLineMixin.lineReach` only. Methods: `ok()`, `refusal(app?)` (the most fixable blocked carrier, as a `Refusal` with facts `app`, `carrier`, `why`), `throughPhrase(viewer)`, `mark()` (*dead — charge it*), `makers()` (corpo keys of branded working carriers) |
| `LicenseCredential` | the licenses a line holds: `{app, kind: 'owned' \| 'subscription', paidThroughS?}` per listing key; `grant`, `stateOf(key, nowS): 'none' \| 'held' \| 'lapsed'`, `setPaidThrough`, `due(nowS)` | `Credential.mint('license')` / `fromData` |

`InstallQuote`, `StoreView`, `AppSale`, `LineRecord`, `BankAnswer` are plain exported types beside
the class whose surface speaks them.

### Documents, kinds and catalogues

| item | why a document |
|---|---|
| kind `line` — `packages/content/exchange/content/kinds/line.yaml`: `filed: register`, `secret`, `fields: {subscriber: string, installedApps: list, credentials: list}`. One per player at `/system/exchange/lines/<key>` | It passes the five-test rubric (`document-store.md`): read by path only; grows with players, not acts; no revision log; no second key; a titled owner (the `exchange` group). It is the Exchange's book about a person, which is exactly what the register transport is for |
| `app-listing` gains `fields:` — `app` (required), `price` (number, default 0), `license` (`free` · `owned` · `subscription`, default `free`), `termDays` (number), `publisher` (string) | Authored metadata nothing writes at runtime; already a document. `AppStore.parse` checks the cross-field meaning: `free` ⇔ price 0; `subscription` ⇒ `termDays > 0`; price > 0 ⇒ `publisher` |

No new catalogue. `AppStore` stays the kernel's (D7).

### Fields, per host

| field | host | empty on |
|---|---|---|
| `manifestsAs` | the four carrier rows | none: `known` (implant, headset), `read` (both phones), `none` (card) |
| `floorApps: [messages, wallet]`, `installedApps: [messages, wallet, calendar, forums]` | the one row `/platform/idea/line` | n/a — one row |
| `ridesField: true` | `app/messages.yaml` | false on the other apps. It is the floor's own marker: one app must say yes, and a rival messenger may |
| `bank: goodkin` | a `BankApp` row | none — every `BankApp` row names its bank; a row without one is refused at `parse` time by the setter |
| `worksUp` (not persisted, default `true`) | `ExchangeWorks`, one singleton | n/a |
| `price`, `license`, `termDays`, `publisher` | listings | every shipped listing is free (a non-goal to price one); the three test listings exercise the rest |

### Retired

- `AetherHostMixin` on `Avatar`, `Phone` and `AetherImplant`; `installedApps:` on the four carrier
  rows.
- `CommandLogic.lendHostedApps` and its three call sites; the device branch of
  `applyHostedAppDeltaImpl`.
- `CommandGiver.lentDeviceRefusal` and `DEVICE_REFUSAL_ROWS` (replaced by `appRefusal`).
- `Comms`: `aetherHostNow`, `isOwnAetherHost`, the `self` contributions (`dm`, `reply`,
  `broadcast`, `chat`), `REFUSAL_LINES` and `cannotSendLine` (its two callers, the `forum` and
  `broadcast` validators, are app verbs the dispatcher now refuses; the build confirms no third
  caller before deleting).
- `AetherHostMixin`: `manifestsAs`, `availableApps`, `installByKey`, the `environment`
  contribution.
- `apps.yaml`'s `on <device>` argument (three places) and `AppsControllerBase.deviceFor`.
- `WalletApp`'s `CredentialWalletMixin` and `defaultCredentialKinds`.
- `TravelCard`'s `CredentialWalletMixin`, `defaultCredentialKinds` and `~nodes` relation.
- `Avatar.installDefaultLoadout`'s four `installApp` calls and its wallet relink (moved to
  `openLine`); the guest-implant half stays.
- `PerceptionLogic.ts:691–699`, the hosted-app modality walk (its own comment: *"substrate-only
  … without changing behavior today"*).
- `BankingControllerBase.resolveBank`.
- The `~apps` relation on `AetherHostMixin`: the build greps `~apps` across `packages/`; with no
  reader it is deleted, with one it moves to `HasLineMixin` as `me:~apps`.
- `docs/subsystems/aether-devices.md:193` (*an app's verbs on its listing*) and the matching
  ceiling comment in `check-data-ideas.ts`: § 12.6 decided the class declares the verbs.

### The command layer

| verb · view | change | does the player see it |
|---|---|---|
| `apps` — `platform/cmd/device/apps.yaml` | No `on <device>`. Bare `apps` prints the line under its through-heading: installed apps (with *lapsed* where it applies), then the store with each price and license kind. Afforded by `HasLineMixin` (`self`). Help rewritten: installing is buying; a subscription renews at its term's end from the account your wallet links; Messages and Wallet cannot be removed | yes |
| `apps install <app>` | + option `--yes` (skip the confirmation). The controller: `quoteInstall` → refusal, or (price due) `PromptApi.confirm` naming the price and term → `install`. A free or already-licensed install prints *free* and does not prompt. Installing a lapsed subscription is the renewal (no second verb, § 12.2a) | yes |
| `apps uninstall <app>` | refuses a floor app; says the license is kept | yes |
| `dm`, `reply`, `chat`, `broadcast` | afforded by `MessagesApp`, not the body. Typed the same | only in `which` and in refusals |
| `pay`, `wallet` | `WalletController` / `PayController` read the wallet as `app.getHost()` (the line). `wallet` lists licenses with the other credentials, under *on your line* | wording only |
| `calendar`, `forum`, `program`, `rodney` | reach the person through `getHost().getAppUser()` | no |
| `bank` — `platform/cmd/banking/bank.yaml` | + argument `bank` (`type: string`, preposition `at`, optional) on the view, so every subcommand takes it. Help gains the bank-app paragraph. Away from a counter `statement`, `balance` and `transfer` answer for the app's bank; `open`, `deposit`, `withdraw`, `borrow`, `book` still say *"There's no bank here."* | yes |
| `which` | the "through" section; `which --verb dm`; `which <carrier>` in two parts (D8) | yes |
| `register`, `teleport`, `procure card` | no view change; `teleport` with no carrier is refused `travel-no-carrier` | refusal wording |

Controllers stay IO: every refusal above is decided by `AetherLine`, `HasLineMixin`,
`BankingLogic` or `FastTravelMixin`, and the controller calls `this.refuse(context, answer)`.

### ⚠ Names

| name | checked against | verdict |
|---|---|---|
| `AetherLine` | `lib/spatial/Line.ts` (geometry), cordage's `Line`/`LineEnd`, `energy`'s `LineAccess`, the TPA's mana *line* | Bare `Line` is taken twice; `Aether*` is the family's prefix (`AetherHost`, `AetherHosted`, `AetherImplant`). Prose says *your line at the Exchange* (requirements § Collisions) |
| `HasLineMixin` | `HasInteractiveMixin` (the precedent for a person-has-one mixin); rejected `Subscriber` (`SubjectSubscriberMixin`, `subscription.md`), `LineHolder` (`lib/stuff/Holder` is a class rung), `LineBearer` (*bearer* means a bearer instrument in `credential.md`) | free |
| `LineCarrierMixin` | `carrying.md` uses *carrier* for a body that carries. The requirements' word for a device is *carrier*; the `Line` prefix keeps them apart | free |
| `LineReach` | `ReachPool`/`reachOf` in `PerceptionLogic` (what an arm reaches) | distinct concept; the prefix disambiguates |
| `ExchangeWorks` | testbed's `works` Business, the rubber works | qualified by `Exchange` |
| `license` (credential kind) | `rg -i licen packages/server/src/mud/lib` — the build runs it; no credential or document kind by that name at plan time | free |
| reason codes | `ls packages/content/*/content/reasons` — the build checks each N16 code before adding | — |

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Hosting apps: `AetherHostMixin` (kept; one composer). Holding
  credentials: `CredentialWalletMixin` (kept; the line composes it). A device saying why it is not
  working: `conferralRefusal` (kept; the carrier hook reads it). Verbs from an app:
  `commandContributions.self` on the app class (kept). A public utility pack: `tpa` (copied).
  Filing a book about somebody: `RegistrarMixin` (reused). A flat-plus-percentage levy: the TPA
  network fee (same formula). Splitting a sale: `Charge.splits` (reused).
- **C2 — Unifying, or adding a head?** Each *replaces* and its survivor:
  - apps on the person and apps on a device → the line. **No survivor**: both hosts stop
    composing `AetherHostMixin` in W2.
  - `lendHostedApps` (environment bucket) and person seeding (self bucket) → one path, the
    line's apps on its person's stack. **No survivor.**
  - `aetherHostNow` → `lineReach`. **No survivor.**
  - `resolveBank` → `BankingApi.bankFor`. **No survivor.**
  - credentials read off `getHostedApps()` (four sites) → `getLine()` / `lineShownTo`. **No
    survivor.**
  - ⚠ **One known duplicate survives, by the owner's ruling:** a pin-tumbler lock's keychain entry
    on the line beside the brass `Key`. Retired by the locks build (requirements § Collisions).
- **C3 — Generic names.** `LineRecord` is the document's data shape and nothing else.
  `StoreView` is what `apps` prints. Neither is "a state of a thing" in disguise; the line's state
  is the two mixins' own fields.
- **C4 — Look-alikes.**
  - `LineCarrier.lineRefusalFor` beside `Augment.conferralRefusal`: intended. One asks *does this
    device work*, the other *does it show a line to this reader*; the card is a carrier and not an
    augment, and a phone answers the second with the first.
  - `LineKeeper` beside `TravelNode`: intended siblings, one kernel protocol per `/system/` pack.
  - `LicenseCredential` beside `TravelCredential`: intended, same family.
  - `HasLineMixin.getCarriers` beside `Comms.borneAugments`: the second is deleted with
    `aetherHostNow` if nothing else calls it (the build checks `MixinApi.getActiveMixins`, which
    has its own walk).
- **C5 — Deliberate divergence.**
  - "in" and "through" stay two relations in `which` (§ 12.6, decided).
  - `AetherHostMixin` stays a mixin though one class composes it: folding it into `AetherLine`
    would rewrite every app's `getHost()` contract for no gain, and a second host kind (a
    walled-garden device row, lens 2) would need it back.
  - Credential kinds stay a closed TypeScript union (Risks R6).
- **C6 — Fault lines for the Api pass** (log in api-normalization-slate Part 8 at the sweep):
  `TemplateApi.appStore()` is a store reader on the template Api; `BankingApi.bankFor` joins
  banking with the line; `EmploymentApi.operatingAccountOf` is how both the TPA and the Exchange
  find a utility's account.

---

## Plan-level decisions

**D1 — The line is a kernel object, filed as a document in the Exchange's register.**
⛔ **Superseded by W9 R1** — the line is the character's state, on the body's snapshot.
*Question:* where the line lives and how it persists. *Choice:* a live `AetherLine` per player body
in the world, and one `line` document per player at `/system/exchange/lines/<key>`, written by the
Exchange through the register transport. No new collection. *Reasoning:*
- A field set on the `Avatar` is ruled out by the owner (*"nothing should be on the person"*), and
  a `ShadeAvatar` never persists, so a line riding the body's record would not reach a shade.
- A `PersistableMixin` host is ruled out by `lint:instanceable` invariant 15 (an Idea is neither
  a container nor a body).
- The document must sit in the **Exchange's** extent, not `/home/<key>`: a player holds the pen
  on their own home, and a line they can edit is a forged license. The register transport is the
  shipped answer to *you file; you do not hold the pen*.
- Lens 5 (continuity) chose: the record survives the body, the device and the epoch. Lens 7 has
  nothing to judge here.
- A guest's `lineKey()` is `null`: the same live object, never filed.

**D2 — The line hosts every app; carriers are windows; the verbs sit on the person's stack once.**
⛔ **Partly superseded by W9 R1/R5** — the person hosts; `openLine` clones nothing and `setAppUser` is gone. Carriers as windows, and the gate at the match, stand.
`openLine` clones `/platform/idea/line`, sets `setAppUser(person)`, asks the keeper for the record
(`readLine(lineKey())`), applies it (`setInstalledApps`, the credentials) or keeps the row's
defaults, relinks the payment credential from `BankingApi.accountIdsOf` (the accounts are the
record, as today), runs `renewDue()`, and keeps. `hostApp` pushes each app's `self` defs onto
`getAppUser()` as `(app, 'self', defs)`. Whether a verb **runs** is asked at the match, where
`lentDeviceRefusal` was: `giver.appRefusal(app)`. The containment delta that used to lend now
calls `_gainCarrier` / `_loseCarrier` on every `HasLine` receiver in the moved carrier's chain, so
the carrier list is exact without a walk at dispatch. A shade has no carrier and `tunedByNature()`,
so its reach is `byNature`. Lens 5 chose.

**D3 — Messages owns `dm`, `reply`, `chat`, `broadcast`; every working carrier shows and spends.**
`MessagesApp` declares the four views. `CommsMixin` keeps what is the person's: held lines,
cohorts, reception. A send goes when `lineReach(null).ok()` and the line has Messages; an arriving
frame is received when some working carrier can show it (`known`, or `read` and the person can
read a screen); each working carrier with a battery spends one use, on a send and on a read (§
12.1: *an honest cost of carrying two*). Messages `ridesField()`, so `AetherLine.appRefusal` never
asks the keeper about it. ⚠ `broadcast` is not named in the requirements' list of Messages verbs;
it moves with the others because it is the same kind of send and cannot stay on a body that no
longer sends (reported).

**D4 — Credentials: issuers write the line directly; readers go through a carrier.**
⛔ **Partly superseded by W9 R3/R4** — the rule stands; it is asked by `presentCredential`, never carried by what the `~person` pool holds. Issuers write the person.
- *Issuing* (`Lock.addToKeychain`, `BankingLogic` link and unlink, `FastTravel.registerFor`,
  a license grant) writes `person.getLine()` and calls `keep()`. The Exchange issues; no device is
  involved. A holder with no line (an NPC) is skipped exactly as today.
- *Presenting* needs a carrier. `reachOf` pushes the line and its apps into `~person` (pool
  `attached`, first) only when `lineReach(null).ok()`. `Lock.opensFor` and the retail
  `reachableCredential` are therefore unchanged in code. A reader that a restricted carrier can
  show to names itself: `FastTravel.ride` asks `traveller.lineReach(this)`, and a `Charge` may
  carry `reader`, which `reachableCredential` tries first.
- Keychain entries move as they are. ⚠ One behavior differs at the edge and is the honest model:
  with the brass key lost **and** no working carrier, a door the keychain alone used to open now
  stays shut (reported).
- The physical `Key`, the NPC `PaymentCard` and Dave's paper ticket are untouched.

**D5 — The travel card is `LineCarrierMixin(Good)`, `manifestsAs: none`.** It shows the bearer's
line to a travel node and to nothing else, so `teleport` reads clearance, and settles the fare,
from the line of whoever holds the card. A lent card rides on the borrower's line. The instrument
gate is `lineReach(node).ok()`; its refusal is `travel-no-carrier`. `register` needs no carrier
(D4, issuing).

**D6 — The purchase.**
- **Order:** `quoteInstall` (every refusal: unknown app, already installed, no keeper for a priced
  listing, publisher without an account, cannot afford) → confirm → `keeper.sell` → license →
  `installApp` → `keep`. `sell` throwing leaves nothing installed and is refused `app-unaffordable`.
- **The split** (in `ExchangeWorks.sell`): `cut = min(price, cutBase + floor(price × cutRate))`;
  `royalty = floor(cut × royaltyRate)`, divided equally among `reach.makers()` with any remainder
  left to the Exchange; a carrier with no maker (the guest's implant, a body tuned by nature) has
  no share, and that share stays with the Exchange. One `Charge`: payee the publisher's operating
  account, splits to the Exchange Business's operating account and to each maker's treasury
  (`BankingApi.ensureCorpoTreasury`, called as `chargeFeeImpl` calls it), method
  `{kind: 'credential'}` only (coin cannot cross the aether).
- **A paid listing's publisher is a Business row** (`EmploymentApi.operatingAccountOf`). A corpo
  publishing a *paid* app is a deferred seam; every shipped listing is free.
- **Where the rates live:** `exchange.cutBase`, `exchange.cutRate`, `exchange.royaltyRate` are
  AppSettings the exchange pack ships, read at the sale. This is the TPA's shape exactly; a
  committee-posted Terms object does not exist as substrate (banking's `Terms` is a counter's fee
  schedule), and inventing one for a path with no paid app in the world is new substrate without a
  consumer. ⚠ Placeholder values `1`, `0.15`, `0.5`: at 10z the legs are 8 · 1 · 1, which is what
  drive step 5 needs to see three statements move (reported — the numbers are the owner's).
- **Licenses.** `owned`: granted once, never lapses. `subscription`: `paidThroughS = now +
  termDays` in game seconds. Uninstalling keeps the license. A subscription that is uninstalled is
  not renewed.
- **Lapse and renewal.** `stateOf(key, now)` is a pure read. `renewDue()` makes **one** attempt
  per due, installed subscription at the listing's current price, through `sell` (so the royalty
  is paid again, to the carriers then); success sets `paidThroughS = now + term` (no charge for
  time away, so no double charge across a boundary) and tells the person in one line; failure
  leaves it lapsed. It runs at three moments: `openLine`, the `apps` verb, and the dispatcher's
  app gate when `licenses.due(now)` is non-empty. `apps install <app>` on a lapsed subscription is
  the manual renewal.
- **The floor** is `floorApps` on the line row. Calendar and Forums are in `installedApps` there
  and not in `floorApps`.

**D7 — The pack and the protocol.** `packages/content/exchange` (`@saxonberg/content-exchange`,
root `/system/exchange`): `pack.yaml` copied from the TPA's (group `exchange`, owner office
`prime-minister`, title extent `/system/exchange`); `content/system/exchange/idea/exchange.yaml`
(a `/platform/idea/Business`: committee over `/system/exchange`, `banksAt: goodkin`, no positions);
`content/system/exchange/idea/works.yaml` (class `/system/exchange/idea/ExchangeWorks`:
`registerPrefix: /system/exchange/lines`, `registerOwner: /system/exchange`, `registerKind: line`,
`authority: /system/exchange/idea/exchange`); `content/kinds/line.yaml`;
`content/settings/exchange.yaml`; `content/reasons/{works-down,no-exchange}.yaml`. The kernel finds
the keeper by `AppApi.setting(exchange.worksPath)` → `StuffApi.singleton` →
`MixinApi.isLineKeeper`. With no keeper a line is a session line, free listings install and a
priced one is refused `no-exchange`: the kernel's own tests need no pack, and `dm` never needs the
Exchange. ⚠ This reads *"the lines are the Exchange's"* as *the Exchange keeps the register*; the
live object's class is the kernel's because the kernel's `Avatar` stands one up for every player
and the kernel suite's `pay`, `dm` and `wallet` tests cannot depend on a pack. `AppStore` stays
kernel for the same reason; the **sale** is the pack's (reported).
The works' state is `ExchangeWorks.worksUp`, set by `setWorksUp(bool)`; nothing in the game sets
it in this build, it is not persisted, and a restart brings the works up. The drive stages it.

**D8 — `which`.** `whichSources` routes every `AetherHosted` source into one `line` section
instead of `groups`: `{heading: 'Your line, through your Hollis Pal', mark?: 'dead — charge it',
dim: boolean, apps: [{name, verbs}]}`, built from `lineReach(null)`. `which --verb dm` names the
app through the rewritten `whereFor`: *dm — Messages, on your line, through your Hollis Pal*.
`which <thing>` for a borne `LineCarrier` adds `carries: {apps: [...]}` beside the thing's own
verbs. The five `aether-*` device rows take `app: text?` and `carrier: text?` and read
*"{{app}} can't reach your line: your {{carrier}} is dead. Charge it."* (the `kept`/`cap` tail
stays for a held send). `aether-none` reads *nothing you carry reaches your line*; a card alone
reads `line-card-only`. Chat frames show none of it; the message-frame tooltip is not built.

**D9 — Bank apps.** `BankApp` is a kernel class with an authored `bank` institution key and the
`bank.yaml` view in `self`. Goodkin's app is two files in `corpo-goodkin`:
`content/corpo/goodkin/idea/app/goodkin.yaml` (class `/platform/idea/BankApp`, `appName: Goodkin`,
`bank: goodkin`) and `content/apps/goodkin.yaml` (`app:` that path, free). `BankingApi.bankFor(word)`
decides: a named bank among the counter here and the line's bank apps; else the counter here; else
the one bank app; two with no name → `bank-which` naming them; none → `no-bank-here`.
`BankControllerBase.execute` hands `atBank` a `{bank, counter}`; `statement`, `balance` and
`transfer` use the key (all they use today); the cash and lending controllers require `counter`
and keep today's sentence. The app needs the key only, so no branch has to be loaded and the corpo
pack names nothing in a realm.

**D10 — Drive staging.** Under *Test & gate strategy*.

**D11 — `lint:data-ideas` learns what an app is.** `MessagesApp` and `BankApp` are verbs-only
classes, as `App`, `WalletApp` and `BroadcastApp` already are. § 12.6 decided that shape, and the
gate's own comment records the caller audit (an app is cloned, hosted, destroyed and is a command
source). So the gate excludes a class whose chain passes through `AetherHostedMixin`, the way it
excludes `ApiLogic`; the ceiling **falls** 10 → 7 and its header loses the *verbs on the listing*
sentence. No rise. ⚠ A gate's rule changes (reported).

---

### Decisions the build made (recorded at build time)

- **B1 — carriers are derived, not tracked** *(stands under W9)* (D2 said `_gainCarrier`/`_loseCarrier`
  from the containment delta). `HasLineMixin.getCarriers()` reads slot occupants and the
  `environment` stack, exactly as the conferral substrate finds a borne augment — every
  good lends `ring` outward, so a carried card is on the stack. No new delta hook; the
  `_gainCarrier`/`_loseCarrier` members do not exist. *Decided by: the nearest pattern
  (`Comms.borneAugments`, which this deletes).*
- **B2 — Messages is not gated by the dispatcher on reach.** An app that rides the field
  (`App.ridesField`, authored on Messages' row) skips `appRefusal` entirely: its verbs ask
  the person's comms (`sendOrHold`), which HOLDS a line that cannot go and sends it when a
  carrier shows the line. Gating `dm` at the dispatcher would have broken held, never
  silent. *Decided by: aether-devices D8, already shipped.*
- **B3 — `ridesField` lives on `App`, not `AetherHostedMixin`** (N17 put it on the mixin).
  On the mixin it formed a second disjoint member cluster (`lint:mixin-clusters` 43 > 42);
  `App` is the one class every app is. The line asks `appRidesField(app)`.
- **B4 — W3 folded into W2, and W2–W6 landed as one commit.** The line joins the
  `~person` pool in W2; with the Wallet app still holding credentials, the scan finds the
  line's empty payment link first. A half-moved wallet is two homes for one credential.
- **B5 — `cannotSendLine` survives**, reworded through the reach: `broadcast` moved to
  Messages, which the dispatcher does not gate (B2), so its validator still needs it.
- **B6 — ⛔ superseded by W9 R7 (no register, nothing to close) — `closeLine` files a closed record** rather than deleting: the register
  transport writes, and `DocumentApi.delete` is the branch owner's gate, which the works
  are not. A closed record reads as no line. No account-deletion path calls
  `PersistableApi.deleteAllFor` in production today, so nothing calls `closeLine` yet.
- **B7 — the makers' royalty is paid into each maker's treasury at the Exchange's own
  bank** (`banksAt` of the Exchange Business). A corpo has no bank of its own on its row.
- **B8 — `travel-no-carrier` is prose from the node** (`TravelRideOutcome.refusal`), as
  every other ride refusal is; no reason row was added for it.
- **B9 — `bank … at <bank>` is on `balance`, `statement` and `transfer` only**, and
  `resolveBank` survives renamed as `counterHere` — finding the counter in reach is IO;
  the decision (counter vs apps vs a tie) is `BankingApi.bankFor(word, counter)`. Bare
  `bank at <bank>` is not offered: a top-level arg beside subcommands needs `fallthrough`.
- **B10 — D11 not needed.** `lint:data-ideas` holds at 10/10: `MessagesApp` and `BankApp`
  declare verbs, so neither is counted. The gate's rule is unchanged.
- **B11 — ⛔ superseded by W9 R2 (a wire body gets a forked copy, never merged) — a wire body's line is a session line** (R4): `SandboxAvatar.lineKey()` is
  `null`. The parked field avatar's line is the record.
- **B12 — `apps install` names the app by its key in the price question** (an app not yet
  installed has no running instance to read its name from) and by its name after.
- **B13 — `LicenseCredential` rebuilds in its constructor** (no `fromData` static):
  `lint:lib-statics` holds at 334.
- **B14 — a carrier is named by its maker's brand** (*your Hollis Pal*), its handle
  otherwise (*implant*, *travel card*). Found by the drive: the handle read *your phone*.
- **B15 — a verb an uninstalled app gives names the app** (`app-not-installed`:
  *Calendar isn't on your line — `apps install calendar` puts it there.*) instead of *I
  don't understand* — drive step 3. `AetherLine.appGiving(verb)` reads each listed row once.
- **B16 — an app is named by its listing's word** (`apps install testbed-plus`), the
  row's key and its running name; `AetherHostMixin.appNamed` (named only by the row key)
  is deleted. Found by the drive: the paid listings could not be named at all.
- **B17 — the gates.** `LICENSE_KINDS` and `LINE_MANIFESTATIONS` are declared closed by
  design in `lint:closed-vocabularies` (each kind is engine behavior); the census reads
  `floorApps` and `authority`; `no-bank-here` became a row (legacy wordings 572 → 571).
  (W9: the census reads `authority` only — `floorApps` is retired.)
- **B18 — W9b and W9c are one commit.** `HasLine` imports `AppWorks`, so the flip cannot land
  without the rename; the plan's two-commit split was not independently landable.
- **B19 — the `Line` slice is proved in `HasLine.persistence.test.ts`**, beside the snapshot
  round trip, not in `Shade.composition.test.ts`: one file proves both of a character's paths
  to another body (the snapshot across a restart, the fork across bodies).
- **B21 — R3 holds for payment (owner, 2026-11-30, option a).** With no carrier a person's
  account is not presented at a till; the counter needs no phone, so cash is the way back. No
  physical bank card, and no payment exemption.
- **B22 — a phone's refusal memo keys on where it is carried** (found by the drive,
  aether-devices step 7, failing one run in two). The memo lasted one game second (~83 ms at
  12×) keyed on the second alone. Taking a pack off moves the pack, not the phone, so the
  phone's hooks never fire. A `packed` answer computed during the act was served to the
  flush check on the next tick, and the held line sat until the next act. The memo now
  keys on `bearer:tier` as well. `Phone.test` asserts the same-second re-read, and goes red
  without the fix. The memo is pre-existing (aether-devices); the Exchange's flush reads it.
- **B20 — the commit hook's override was not used.** The flip deletes files while the branch
  is behind master; the hook counted only master's own deletions ("carried, not counted") and
  let the commit through without `SAXONBERG_ALLOW`.

## ⭐⭐ Host placement

> ⚠ W9 moves `AetherHostMixin` and `CredentialWalletMixin` onto `Avatar` (through `HasLineMixin`)
> and the floor onto the app row — see *W9 host placement*.

| item | host | what composing it claims |
|---|---|---|
| `HasLineMixin` | `Avatar` (abstract `lib/character/Avatar`) | every player body has a line: primary, shade, guest, sandbox. All four mean it (requirements: a guest has a line; a shade reaches its line by nature). NPC classes (`Cast`, `Extra`) do not compose it, so "NPCs have no line" needs no guard |
| `LineCarrierMixin` | `Phone`, `AetherImplant`, `TravelCard` | each shows a line when borne. No general base is widened: not `Good`, not `AugmentMixin` (the card is not an augment), not `WieldableMixin` |
| `manifestsAs` | `LineCarrierMixin` | all four rows author it |
| `AetherHostMixin` | `AetherLine` only | the one thing that hosts apps |
| `CredentialWalletMixin` | `AetherLine`, `PaymentCard`, `Key` | unchanged for the two bearer instruments; `WalletApp` and `TravelCard` leave |
| kind `license` | `AetherLine.defaultCredentialKinds` only | a card or a key never holds a license |
| `getAppUser` | `AetherHostMixin` | true of its one host |
| `ridesField` | `AetherHostedMixin` | asked of every app; one says yes. Not a guard: it is the floor's definition, and a second messenger is the second yes |
| `floorApps` | the line row | content, not code: an author's walled-garden line is another row |
| `bank` | `BankApp` | every instance has one |
| `worksUp` | `ExchangeWorks` | one singleton |
| `Charge.reader` | the `Charge` value | set by one caller (the TPA fare); absent means the payer's own use. The retail path never sets it |

**Guard test.** No new guard re-narrows a host set. The nearest thing is `lineKey() === null`
skipping `keep()`: that is a read finding nothing to file (a skip, P3), decided by the person.
**Quiet-no test.** `lineRefusalFor(bearer, null)` answers "no" on one host of three (the card),
by its authored `manifestsAs: none`.

---

## Convention conformance

- **`props:` / `cast:`** — no place is added; no row authors `container:`.
- **Locations, not rooms** — no location class is touched.
- **Paths** — kernel classes at `/platform/idea/…`; the pack at `/system/exchange/<branch>/…` with
  its own root (so `classFileOf` resolves `ExchangeWorks` into the pack); Goodkin's app row under
  `/corpo/goodkin/idea/app/`; test rows under `/world/testbed/idea/app/`.
- **Module categories** — two mixins and one value class in `lib/augmentation/`, three instanceable
  classes in `platform/idea/`, one pack class in the pack's `src/idea/`. No Api, logic singleton
  or helper in the pack. No new category.
- **Module scope** — declarations only; the keeper is resolved at use.
- **Import boundary** — the pack imports `@saxonberg/server/mud/lib/…` and `…/api/…` by package
  specifier only.
- **Verbs on objects** — `person.lineReach()`, `line.install()`, `carrier.lineRefusalFor()`,
  `works.sell()`. The one Api static has no world-object parameter.
- **Privacy** — mixin state is TypeScript `private` with `_` (`_line`, `_carriers`); no `#`.
  Other Stuff reads through methods.
- **American English.**
- **P3 refuse / skip / throw** — every failed install, uninstall, renewal, bank choice and ride
  is a `Refusal` with a reason row; a session line's `keep` is a skip; a failed filing is a
  `persistence` diagnostic; a listing that names no `App` row throws at `parse` (the installer's
  check).
- **P4 no duck typing** — the kernel reaches the pack only through `MixinApi.isLineKeeper`; the
  TPA pack reaches the kernel through `MixinApi.isHasLine` / `isTravelNode`. No `?.()`.
- **P5 the mixin decides** — see the command layer.
- **P6 persistence per content** — the line is filed; a guest's is not; the works' state is not;
  carriers persist as goods as before, now without an app list.
- **P7 load on use** — the keeper by its setting's path; a listing by `AppStore`; the line by its
  person's key. Nothing joins the boot roster.
- **P8 names** — above.
- **Gates this build must pass:** `lint:family` whole, and by name `lint:instanceable`,
  `lint:mixin-names` (three new constants in `lib/mixin.ts`), `lint:data-ideas` (D11),
  `lint:view-keys`, `lint:one-word`, `lint:command-views`, `lint:reachability`,
  `lint:object-verbs`, `lint:mixin-clusters`, `lint:document-kinds`, `lint:untitled`,
  `lint:boundary-roles` (`ExchangeWorks` declares its role as `ShipRegister` does),
  `lint:imports`, `lint:module-scope`, `lint:schema` (unchanged: no collection),
  `lint:wire-content` (ceiling unchanged), `lint:test-bootstrap`.

### The review questions

| | answer |
|---|---|
| **P1** | The table under *New substrate*. `LineKeeper` has one implementer: it is the kernel↔pack seam (`TravelNode` precedent), and the alternative is the kernel naming `/system/exchange`. `LineCarrier.lineRefusalFor` has three implementers. Generalizations delete their specifics (C2) |
| **P2** | *Host placement* |
| **P3–P8** | *Convention conformance* |
| **P9** | `apps` help states the price confirmation, `--yes`, renewal at term end and the floor; `bank` help states `at <bank>` and what works away from a counter. No dispatcher flag is added. Renewal is told in a line each time |
| **P10** | The line's record and the listing fields are documents. No new data-only `Idea` (D11 removes three from the census) |
| **P11** | No caller branches on a carrier's or a publisher's kind: the carrier answers `lineRefusalFor`, and a paid publisher is a Business by rule |
| **P12** | `bankFor` replaces `resolveBank`; `lineReach` replaces `aetherHostNow`; `install` absorbs `installByKey`. No synonym survives |
| **P13** | Each new member sits under its mixin's header sentence (above). `CommsMixin` shrinks to comms |
| **P14** | A renewal is the one act that moves money without a typed command; it is the subscription's stated contract and always tells. `bank` never picks between two banks. No default carrier exists: all working carriers show |
| **P15** | `--yes` and `at <bank>` are options. Nothing is imposed; the defaults are *confirm* and *the counter you are at* |

**P9–P14 per item** (✓ = passes; a note where the answer is not obvious):

| item | P9 | P10 | P11 | P12 | P13 | P14 |
|---|---|---|---|---|---|---|
| N1 `AetherLine` | ✓ `apps` help | ✓ behavior, not metadata | ✓ | ✓ | ✓ | ✓ |
| N2 `HasLineMixin` | ✓ | n/a | ✓ | ✓ replaces `aetherHostNow` | ✓ | ✓ every working carrier, no pick |
| N3 `LineCarrierMixin` | ✓ `look` says what a carrier shows | n/a | ✓ the carrier decides | ✓ | ✓ | ✓ |
| N4 `LineReach` | ✓ it is what `which` prints | n/a | ✓ | ✓ | ✓ | ✓ |
| N5 `LineKeeperMixin` | n/a | n/a | ✓ | ✓ | ✓ | ✓ |
| N6 `ExchangeWorks` | ✓ `works-down` names it | ✓ | ✓ | ✓ | ✓ | ✓ nothing flips it unseen |
| N7 pack + Business row | n/a | ✓ | ✓ | ✓ | ✓ | ✓ |
| N8 kind `line` | n/a | ✓ a document | ✓ | ✓ | ✓ | ✓ |
| N9 `license` | ✓ `wallet` lists it | ✓ a credential record | ✓ | ✓ | ✓ credential family | ✓ renewal tells |
| N10 listing fields | ✓ `apps` shows price and kind | ✓ | ✓ | ✓ | ✓ | ✓ |
| N11 `MessagesApp` | ✓ `which --verb dm` | ✓ D11 | ✓ | ✓ | ✓ | ✓ |
| N12 `BankApp` | ✓ `bank` help | ✓ D11 | ✓ | ✓ | ✓ | ✓ |
| N13 `bankFor` | ✓ | n/a | ✓ it is the decision | ✓ replaces `resolveBank` | ✓ banking | ✓ refuses a tie |
| N14 `Charge.reader` | n/a | n/a | ✓ data on the charge | ✓ | ✓ | ✓ |
| N15 settings | ✓ `config` reads them | ✓ settings kind | ✓ | ✓ | ✓ | ✓ |
| N16 reasons | ✓ | ✓ reason documents | ✓ | ✓ five rows reworded, not doubled | ✓ | ✓ |
| N17 `floorApps`, `ridesField` | ✓ refusal and help name the floor | ✓ row fields | ✓ | ✓ | ✓ | ✓ |
| N18 `--yes`, `at <bank>` | ✓ in the view | n/a | ✓ | ✓ | ✓ | ✓ |
| N19 `which` fields | ✓ | n/a | ✓ | ✓ | ✓ | ✓ |

---

## Waves

Each ends at a commit with `pnpm test:near`, the touched packs' vitest and `lint:family` green.

### W1 — The shapes (additive)

✅ **Done** (9d312a6e4). As planned, except B1: no carrier bookkeeping members.


*Goal:* the new substrate exists and is unit-tested; nothing uses it. *Decisions:* D1, D2, D5 (the
mixin only).
- New: `lib/augmentation/{HasLine,LineCarrier,LineReach,LineKeeper}.ts`,
  `platform/idea/AetherLine.ts`, row `packages/content/platform/content/platform/idea/line.yaml`,
  `TemplatePaths.line` (`lib/paths.ts`), `Mixins.HasLine|LineCarrier|LineKeeper` and their
  `_mixinRefusal` words (`lib/mixin.ts`), `MixinApi.isHasLine|isLineCarrier|isLineKeeper`
  (`api/mixin.ts`, spelled as `isHasInteractive` is), `AetherHostMixin.getAppUser/setAppUser`.
- `AetherLine` here has hosting and the wallet composed, `keep()` as a skip with no keeper, no
  purchase.
- *Acceptance:* unit tests — `LineReach` for zero, one, two carriers, a blocked carrier, by
  nature, a reader-only carrier; `AetherLine` installs from its row's list.
- *Commit:* `feat(exchange): W1 the line, the carrier and the reach`.

### W2 — The flip: apps live on the line

✅ **Done** (f9354d7b6, with W3–W6 — B4). Surprise: `Phone` stayed on its bearer's stack only through `switch` once `apps` left the environment bucket — the conferral leg still finds it. `look phone` says *It shows your line.*


*Goal:* nothing is on the person or a device. *Decisions:* D2, D3.
- `Avatar.ts`: `HasLineMixin` where `AetherHostMixin` was; `installDefaultLoadout` keeps the guest
  implant and calls `openLine()`.
- `Phone.ts`, `AetherImplant` (and its `lib` base): `LineCarrierMixin` for `AetherHostMixin`;
  `Phone.lineRefusalFor` returns `conferralRefusal()`; `look phone` says *It shows your line.* to
  a bearer it works for, in place of the app list (`Phone.ts:202`).
- `CommandLogic.ts`: `applyHostedAppDeltaImpl` pushes onto `host.getAppUser()`; `lendHostedApps`
  deleted; the containment delta (`:4891`, `:4947`) notes carriers gained and lost.
  `CommandGiver.ts`: `_seedHostedAppSources` seeds from `getLine()`; the pass-over at `:1479`
  calls `giver.appRefusal(app)` (awaiting `renewDue` first when a license is due — a no-op until W5).
- `PerceptionLogic.ts`: `pushHosted` pushes the line and its apps when `lineReach(null).ok()`;
  `:691–699` deleted.
- `MessagesApp.ts`; `app/messages.yaml` → that class, `ridesField: true`. `Comms.ts` per D3.
- `ForumsMixin`, `CalendarAppMixin`: operator is `getHost()?.getAppUser()`.
- `apps`: view without `on <device>`; the three controllers call `storeView` / `install` /
  `uninstall` on `giver.getLine()` after `lineReach(null)`; the floor refusal.
- Content: drop `installedApps:` from the four carrier rows; add `app/…` listings for wallet,
  calendar and forums (`content/apps/`) so a removed one can come back from the store.
- `AetherHosted.whereFor`, and the five `aether-*` rows, take their D8 wording here (the refusal
  must already name app and carrier once the device no longer hosts).
- B4: grep `installedApps`, `getHostedApps`, `isAetherHost(`, `isOwnAetherHost`, `hasApp(` across
  `packages/` — every hit is rewritten or deleted.
- *Acceptance:* a new character has four apps and `dm` works; two phones both spend; a dead phone
  refuses `calendar` naming app and phone; `apps uninstall messages` is refused; a guest and a
  shade each `dm`. The rewritten `aether-devices` unit suites pass.
- *Commit:* `refactor(aether): W2 apps live on the line — per-device and per-person hosting retired`.

### W3 — Credentials on the line

✅ **Done** (f9354d7b6). The fare and mana tests now ride on a carried card, so `Charge.reader` is exercised.


*Decisions:* D4, D5.
- `WalletApp` loses the wallet mixin and gains `getWallet()` (its host); `WalletController`,
  `PayController` read it.
- `BankingLogic`: link and unlink write `getLine()`; `reachableCredential(actor, reader?)`;
  `Charge.reader` (`lib/banking/Charge.ts`).
- `Lock.addToKeychain` writes `getLine()`.
- TPA pack: `registerFor`, `renderDepartures`, `ride` (gate, clearance, `reader: this` on the fare
  charge), `TravelCard` → `LineCarrierMixin(Good)` with its `lineRefusalFor`, row comment fixed;
  `packages/content/tpa/content/reasons/travel-no-carrier.yaml`. `TeleportController.ts:446`.
- *Acceptance:* the TPA pack's vitest (`tpa-identity-binding`, `tpa-fare`, `FastTravel`,
  `RegisterController`) rewritten to the line and green; a lent card rides on the borrower's
  clearance; card-only pays the fare from the line; a dorm key opens its door.
- *Commit:* `refactor(credential): W3 credentials on the line; the travel card is a carrier`.

### W4 — The Exchange pack: the register and the works

✅ **Done** (f9354d7b6). B6, B11. `Avatar.save()` keeps the line as the backstop.


*Decisions:* D1, D7.
- `packages/content/exchange/` (files in D7), `package.json`, `tsconfig.json`, `vitest.config.ts`
  copied from the TPA pack; the root `package.json` dependency; `pnpm install`.
- `AppSettingKeys.exchange*` (`lib/config/AppSettings.ts`).
- `AetherLine.keep()` files; `openLine` restores; `keep()` after: install, uninstall, register,
  key issue, account link, license change. `Avatar.save()` also keeps the line; the sign-out path
  awaits it before the body is retired.
- `ExchangeWorks`: `readLine`, `fileLine`, `closeLine`, `worksRefusal`, `setWorksUp`/`isWorksUp`.
  The account-deletion path that calls `PersistableApi.deleteAllFor` also calls `closeLine`.
- `AetherLine.appRefusal` asks the keeper unless `ridesField()`.
- *Acceptance:* pack vitest — file and read back; a guest files nothing; works down refuses
  `calendar` and not `dm`; an integration test that destroys and re-stands a person and finds
  apps, clearance and keychain intact.
- *Commit:* `feat(exchange): W4 the pack — the register of lines and the works`.

### W5 — The purchase

✅ **Done** (f9354d7b6). B12, B13. Renewal is tried once per term end (`listing@paidThrough` marks), so an unfunded lapse is not re-billed on every command.


*Decision:* D6.
- `app-listing.yaml` `fields:`; `AppStore.parse` and `StoreApp`.
- `Credential.ts`: kind `license`, `LicenseCredential`, `SerializedCredential.licenses`.
- `AetherLine.quoteInstall` / `install` / `renewDue` / `setLicenseTerm`; `ExchangeWorks.sell`.
- `AppsInstallController`: the confirm and `--yes`; `apps` prints prices; `wallet` lists licenses.
- Reasons `license-lapsed`, `app-unaffordable`, `app-floor` (platform), `no-exchange` (pack).
- test-fixtures: `content/apps/{testbed-notes,testbed-plus,testbed-teller}.yaml` and rows under
  `content/world/testbed/idea/app/` — `testbed-notes` (class `/platform/idea/App`, owned, 10,
  publisher the testbed works Business), `testbed-plus` (class `/platform/idea/BroadcastApp`,
  subscription, 10, `termDays: 30`; it gives `program`, so a lapse has a verb to refuse — the
  drive's subscriber does not install Broadcast), `testbed-teller` (W7).
- *Acceptance:* unit — the split arithmetic for one and two makers and a makerless carrier; a
  refused purchase posts no ledger entry; reinstall is free; a funded due subscription renews
  once and an unfunded one lapses; two reads across one boundary charge once.
- *Commit:* `feat(exchange): W5 installing is buying — licenses, the split, renewal`.

### W6 — How it shows

✅ **Done** (f9354d7b6). `sourceShown` for an app now asks whose line it is on (the line is never carried or perceived).


*Decision:* D8.
- `CommandLogic.ts` `whichSources` / `whichSourceOf` / `whichImpl`; `WhichAnswer.line`,
  `.carries` (`api/command.ts`, `packages/types/src/index.ts`);
  `packages/client/src/components/cards/WhichBody.tsx` renders the section, greyed with its mark.
- `aetherWord` (the status bar's AETHER row) reads the reach.
- *Acceptance:* `command-which.test.ts`, `card-which.test.ts`, `WhichBody.test.tsx` extended;
  one, two and zero working carriers; by nature.
- *Commit:* `feat(which): W6 the through section`.

### W7 — Bank apps

✅ **Done** (36b51516d). B9.


*Decision:* D9.
- `platform/idea/BankApp.ts`; `BankingApi.bankFor`; `bank.yaml` (`at`), `BankControllerBase` and
  the bank controllers; reasons `bank-which`.
- `corpo-goodkin`: the app row and the listing. test-fixtures: `testbed-teller`
  (`/platform/idea/BankApp`, `bank: testbed-bank`).
- *Acceptance:* statement and transfer away from a counter; `deposit` refused as today; two apps
  → `bank-which`; `at goodkin` answers; at a counter the counter wins.
- *Commit:* `feat(banking): W7 a bank's app — statement and transfer from anywhere`.

### W8 — Gates, drive, walk, docs

⚠ In progress when W9 was planned. Its docs list and drive are finished by **W9d**, after the flip.

- `check-data-ideas.ts` (D11).
- The wire drives and the e2e walk (`e2e/tests/the-exchange-walk.spec.ts`).
- Docs: new `docs/subsystems/exchange.md`; `aether-devices.md` (the stale deferred seam at `:193`,
  hosting, `apps`), `credential.md` (the wrong `WalletApp`/`TravelCard` paths, the kinds list,
  *the issuer is the truth* retired), `fasttravel.md`, `comms.md`, `banking.md`,
  `command-routing.md` (`which`), `persistence.md:1027`, `content-packs.md`. `CLAUDE.md`'s map line
  is the sweep's.
- The drive record appended below.
- *Commit:* `test(exchange): W8 the drive, the walk and the docs`.

---

## ⭐⭐⭐ W9 — the line is the character's (re-planned in place, 2026-11-29)

**W1–W7 are built; two of their premises were wrong.** The owner's review of MR !742 rejected:

1. **A separate line object with its own persistence path.** *"The account means the character."*
   Apps, licenses and aether credentials are the character's state. `AetherLine` (a live `Idea`
   per body) filed through `ExchangeWorks`' register is a feature-specific door to a job the repo
   already does: the identity-keyed snapshot on the body of record, and Forkable slices for the
   bodies minted from it.
2. **"Presenting needs a carrier" as object layout.** `reachOf`'s `pushHosted` put the line in the
   `~person` pool only while a carrier reached, so `Lock.opensFor`, `reachableCredential` and
   `FastTravel.ride` got the rule by accident. The owner: *"working around UX issues with
   architectural solutions."* The rule is an explicit check where it is asked.

The product does not change: the requirements, the drive and the acceptance criteria stand. "Your
line" stays the player's word for it. W9 supersedes D1, D2 (the object half), D4 (the pool half),
B6 and B11, and the rows of *New substrate*, *The surface, by kind*, *Host placement*,
*Reachability wiring* and *Risks* named in each subsection below. Where this section and an
earlier one disagree, this section is the plan.

### W9 grounding

Verified by opening the files, 2026-11-29, branch `build/the-exchange` at `a1e63dc9e`.

**How state crosses a player's bodies today**

- `lib/persistence/Forkable.ts`: a layer offers `forkSlice_<Name>()` and accepts
  `mergeSlice_<Name>(slice)`; `applyForkedState(slices, allowlist?)` calls the appliers
  **synchronously** and ignores what they return. Policy is the caller's allowlist.
- `PersistableLogic.forkRuntimeState` (`platform/idea/api/PersistableLogic.ts:1730`) collects under a
  system root and applies in the caller's context. It is `async` already (it awaits shadow
  followers). Two callers: `ConditionLogic.mintShadeFrom` (`:1112`) and `SandboxLogic` (`:370`).
- `mergeRuntimeState` has **one** caller, the sandbox exit (`SandboxLogic.ts:467`), with
  `EPISTEMIC_MERGE_ALLOWLIST = ['Contacts']` (`:90`).
- **Contacts** (`lib/social/Contacts.ts`): `_contacts` is `{persistent, runtimeState}` on the
  body's snapshot, and `forkSlice_Contacts` / `mergeSlice_Contacts` (`:169–179`) carry it to a
  shade and a wire body. This is the shape W9 copies.
- ⚠ **The calendar does not cross.** `CalendarMixin.calendarEntries` (`lib/calendar/Calendar.ts:78`)
  is `{persistent, runtimeState}` on the snapshot, and the file has **no** `forkSlice_`. A shade's
  and a wire body's calendar is empty today. Reported (*Open for the owner* O2); not this build's.
- ⚠ **Nothing a shade changes comes back.** `reembodyImpl` (`ConditionLogic.ts:1188`) destructs
  the shade and loads the body from its snapshot with no merge; a shade's sign-out destructs it
  and the next login re-forks from the restored body (`embodyForSessionImpl`, `:1133`). A contact
  added while dead is lost today. See R2 and O1.
- `ShadeAvatar` and `SandboxAvatar` both answer `shouldPersist() → false`; `Avatar.save()` returns
  early for a guest. `PersistableLogic.optedOutOfPersistence` (`:127`) makes a capture of any of
  them a no-op.
- `docs/subsystems/sandbox.md:98`: `bank_ledger` is a **STAMP** collection (*"the game genuinely
  runs, then reverts"*); `:186`: mixin state crosses as a fork slice, not through the table.
- *"A ghost cannot spend"* is the owner's ruling of 2026-10-01
  (`packages/content/platform/content/platform/cmd/banking/bank.yaml:24–28`); `pay` carries
  `requiresEmbodied` (`banking/pay.yaml:18`). The TPA's `register` and `teleport` views carry no
  such tag.

**The snapshot**

- Capture takes every declared persistent field (`MixinApi.getAllPersistentFields`,
  `PersistableLogic.ts:840`); restore writes them back through the applier in `restore` mode,
  drift-guarded to declared fields (`:838–868`).
- `AetherHostMixin.installedApps` is `{persistent}` and `setInstalledApps` reconciles the live
  apps to the list (`lib/augmentation/AetherHost.ts:185`). `CredentialWalletMixin.credentials` is
  `{persistent, runtimeState}` through an accessor pair (`lib/credential/CredentialWallet.ts:71`).
  Both are already the right shape for a snapshot; on master `Avatar` composed `AetherHostMixin`
  and its installed list rode the snapshot (aether-devices D2). What master lost at a restart was
  the credentials, because they sat on the `WalletApp` instance, which is re-cloned.
- `PersistableApi.captureHostOf(stuff)` (`api/persistable.ts:156`) is the shipped event-driven
  capture *"after a mutating act"* (42 call sites); `nearestPersistableHost` returns a body itself.
- Avatar autosaves every `world.autosave.interval` (5 minutes), saves at sign-out and destruct,
  and is captured at shutdown. The wire harness's `restartWorld()`
  (`packages/wire/src/harness/world.ts:727`) is `stopWorld` (a graceful stop) then a boot.
- The rows: `packages/content/platform/content/platform/agent/PrimaryAvatar.yaml` (*"Editing THIS
  YAML is how you change the defaults"*; a guest clones it too), `agent/ShadeAvatar.yaml` and
  `agent/sandbox/SandboxAvatar.yaml` (each `data: {playerId: ""}`), and `idea/line.yaml`
  (`installedApps` × 4, `floorApps` × 2).

**What reads a credential, and what the pool holds**

- `reachOf` pushes `actor` as `self` first, unconditionally (`PerceptionLogic.ts:1825`). Once the
  character is the wallet, every pool scan finds it, carrier or no carrier. So the explicit check
  is required, not optional.
- Pool scans for a wallet: `Lock.opensFor` (`lib/lock/Lock.ts:92`) and `reachableCredential`
  (`BankingLogic.ts:1328`). Direct reads through the line: `FastTravel.ride` (`:590`),
  `bankForImpl` (`BankingLogic.ts:1370`).
- Every other `MixinApi.isCredentialWallet(x)` asker, checked against an Avatar becoming one:
  `Tangible.leaveImpression` (`lib/material/Tangible.ts:596`) returns the face likeness for an
  agent before it reaches the key read (`:574`); `Mould.ts:1334` narrows a cast good;
  `EmploymentLogic.ts:625` walks carried contents; `consigns.ts:329`, `stocks.ts:241` and
  `farms.ts:214` filter goods; `WalletFreezeController.ts:26` narrows its `card` argument (W9b
  verifies what that argument can bind).
- `HasLine.getLine()` shares its name with `Positioned.getLine()` (a craft's river line) and `LineEnd.getLine()` (cordage).
- `lint:mixin-clusters` measures **43 / ceiling 43** on this branch (run 2026-11-29). There is no
  headroom.
- `App` is the one class every app is, and already carries the authored `ridesField`
  (`platform/idea/App.ts:27`, B3).

### W9 decisions

Numbered R1–R10. ⚠ The older *Risks & opens* section also numbers its entries R1–R9; this section
cites those as *Risks & opens* R*n*, and its own risks are W9.1–W9.5.

**R1 — The line is the character's state, on the character.** `HasLineMixin` composes
`AetherHostMixin` and `CredentialWalletMixin` inside itself (`class HasLineMixin extends
CredentialWalletMixin(AetherHostMixin(Base))`, as `AetherHostMixin` already extends
`RelatingMixin(Base)`), and stays on `Avatar` where it is. The person hosts their apps and holds
their credentials; there is no line object. `AetherLine`, its row and `TemplatePaths.line` are
deleted, and its methods move onto `HasLineMixin` (R5). *Reasoning:*
- The owner decided the host. The plan decides the shape: one mixin, because "your line" is
  exactly the join of the three (what is installed, what was issued, how it reaches you), and
  `appRefusal` and the sale both need all three.
- **Persistence is the body's snapshot and nothing else.** `installedApps` and `credentials` are
  already declared persistent, so they ride `holder_snapshots` under the identity key with no new
  code path. A guest persists nothing, as every guest field does.
- **A rider was considered and refused.** `PersistableApi.adoptRider` would keep `AetherLine` as a
  second object inside the body's record. It answers "where is it saved" and leaves the thing the
  owner rejected: a separate object that is the account.
- **The forgery argument of D1 does not apply.** D1 put the record in the Exchange's extent
  because a document under `/home/<key>` is under the player's pen. A snapshot is not in a
  path-addressed tree, no title reaches it, and restore is drift-guarded to declared fields.
- `static defaultCredentialKinds = ['payment', 'travel', 'key', 'license']` moves to
  `HasLineMixin`.
- Lens 5 (continuity) still chooses: the state survives the device. It now survives the body by
  the mechanism every other piece of a character uses.

**R2 — Other bodies get the state by a fork slice, and nothing merges back.** `HasLineMixin`
implements `forkSlice_Line()` (`{installedApps: string[], credentials: SerializedCredential[]}`,
copies) and `mergeSlice_Line(slice)` (applies both through their setters). No allowlist changes.
Per body:

| body | gets | writes back |
|---|---|---|
| `PrimaryAvatar` | its own snapshot | the snapshot |
| guest (`PrimaryAvatar`, `isGuest`) | the row's defaults, for the session | nothing (`Avatar.save` guard) |
| `ShadeAvatar` | the real state, by `mintShadeFrom`'s `forkRuntimeState` | nothing — as `Contacts` today (O1) |
| `SandboxAvatar` | a copy of the real state, by `SandboxLogic`'s `forkRuntimeState` | nothing: `Line` is not on `EPISTEMIC_MERGE_ALLOWLIST`. Material state in a circle runs and reverts, as its `bank_ledger` rows do |
| NPC (`Cast`, `Extra`) | none — never composes `HasLineMixin` | — |

- **The wire body is decided by `sandbox.md`, not by taste.** Inside a circle the character is
  still the character, so the apps and credentials travel like the shell slices do. A purchase
  made there posts stamped ledger rows that the exit discards, and the license dies with the
  body: the same answer on both sides. This supersedes B11 and *Risks & opens* R4 (two bodies writing one
  document cannot happen: only the body of record writes a record).
- **A slice applier may now be asynchronous.** Standing an app up is a clone, so
  `mergeSlice_Line` returns the promise from `setInstalledApps`. `applyForkedState` collects any
  promise an applier returns and returns `void | Promise<void>`; `forkRuntimeState` (already
  `async`) awaits it; `mergeRuntimeState` stays synchronous and throws a typed error if an
  allowlisted applier returns a promise (P3). This generalizes the shipped protocol; it adds no
  second one.
- **The floor is on every body's row**, so it never depends on a fork landing:
  `ShadeAvatar.yaml` and `SandboxAvatar.yaml` author `installedApps: [messages, wallet]`, and the
  fork reconciles that to the real list (R6).

**R3 — Presenting is one explicit method: `presentCredential(kind, reader)`.** On
`CredentialWalletMixin`: `presentCredential<K>(kind: K, reader: Stuff | null):
CredentialByKind[K] | undefined`, a `@hook` whose default is `getCredential(kind)` (a bearer
instrument presents whenever it is in hand). `HasLineMixin` overrides it: the credential when
`this.lineReach(reader).ok()`, else `undefined`. `reader === null` is an ordinary lock or till; a
terminal a restricted carrier shows the line to names itself. The rule lives in that one override,
built on `LineReach`, and every reader says *present* at its call site:

| site | today | after W9 |
|---|---|---|
| `Lock.opensFor` (`lib/lock/Lock.ts:92`) | pool scan + `getCredential('key')` | pool scan + `presentCredential('key', null)` |
| `reachableCredential` (`BankingLogic.ts:1328`) | `lineShownTo(reader)` first, then pool scan + `getCredential` | one pool scan + `presentCredential('payment', reader ?? null)`; the first-try block is deleted |
| `FastTravel.ride` (`packages/content/tpa/src/lib/FastTravel.ts:590`) | `lineShownTo(this)` then `getCredential('travel')` | `traveller.lineReach(this)` for the `travel-no-carrier` wording, then `traveller.presentCredential('travel', this)` |
| `bankForImpl` (`BankingLogic.ts:1370`) | apps of `lineShownTo(null)` | `actor.lineReach(null).ok() ? actor.getHostedApps() : []` |
| the dispatcher's app gate (`CommandGiver.ts:1475–1486`, `appRefusalFor` at `:639`) | `giver.appRefusal(app)` | unchanged: already explicit |

**Not readers** (they call `getCredential` / `ensureCredential` and need no carrier):
- *Issuers:* `Lock.addToKeychain` (`:184`), `FastTravel.registerFor` (`:295`),
  `issuedPaymentCredential` (`BankingLogic.ts:1352`), a license grant.
- *The holder's own read of their record:* `WalletShowController.onYourLine` (an app verb, already
  gated by the dispatcher), `TeleportController.registeredNodes` (`:443`, naming a destination),
  `FastTravel.renderDepartures` (`:510`, the board's *not yet registered* marks). The ride itself
  is the gate.

The D4 edge is kept and is now deliberate: with the brass key lost and no working carrier, the
keychain entry does not open the door, because `presentCredential` answers `undefined`.

**R4 — The `~person` pool is layout again, and carries no rule.** `pushHosted(actor)` returns to
master's shape: `if (!MixinApi.isAetherHost(actor)) return; for (const u of actor.getHostedApps())
push(u, 'attached')`, unconditionally, for the actor only (a carrier hosts nothing). The pool then
holds the person (`self`, first), their apps, and what they carry. The person **is** a
`CredentialWallet` in that pool at all times; R3 is what stops a dead-phone keychain, never the
pool.

**R5 — Where the line's methods go (P13).** `HasLineMixin`'s header becomes: *this person has a
line — the apps installed, the credentials issued — and reaches it through what they bear.* Every
former `AetherLine` member is about that sentence and moves there unchanged in behavior:
`quoteInstall`, `install`, `uninstall`, `appNamed`, `appGiving`, `storeView`, `offered`,
`licenseStates`, `unknownApp`, `nameOf`, `hasRenewalDue`, `renewDue`, `setLicenseTerm`, the works
half of `appRefusal` (folded into the one `appRefusal`), and the private `buy`, `listings`,
`listingFor`, `dueUntried`, `tell`. The exported types (`InstallQuote`, `StoreView`,
`StoreInstalled`, `StoreOffered`, `LineRefusal`, `InstallDone`, `UninstallDone`) move beside the
mixin.
- `openLine()` keeps its name and loses the clone: it finds the works (`exchange.worksPath`, held
  as a weak `_works`), relinks the payment credential from `BankingApi.accountIdsOf`, and runs
  `renewDue()`. Idempotent; `Avatar.installDefaultLoadout` still calls it.
- **Retired with no survivor:** `getLine`, `lineKey` (and both overrides), `lineShownTo`,
  `standLine`, `keep`, `keepSoon`, `fileNow`, `record`, `restoreFor`, `findKeeper`'s register
  half, `getFloorApps`/`isFloorApp` on the line, `appRidesField` (the app is asked directly).
- **Saving.** *Capture is explicit after a mutating act* (`persistence.md:664`). An act that moves
  money ends with `await PersistableApi.captureHostOf(me)`: a paid `install`, a renewal, and
  `setLicenseTerm`. A license must never trail the ledger. Everything else (a free install, an
  uninstall, a key cut, a stop registered) rides the body's own cadence, exactly as the brass key
  in the same pocket does. The payment link needs no save at all: it is rebuilt from the accounts
  at every `openLine`.
- `AetherHostMixin` loses `getAppUser`, `setAppUser` and `_appUser`: the host is the person, and
  `applyHostedAppDeltaImpl` pushes onto the host as master's person branch did.

**R6 — The defaults are the character row's; the floor is the app's.**
- `installedApps` (Messages, Wallet, Calendar, Forums) is authored on
  `platform/agent/PrimaryAvatar.yaml`. The template phase stands them up at birth; a returning
  player's snapshot then replaces the list through `setInstalledApps`, so an uninstalled Calendar
  stays uninstalled. A guest clones the same row.
- `floorApps` is deleted. *Can't be uninstalled* is identical on every character, so by P2's
  mirror test it is a fact about the app: `floor: true` on `app/messages.yaml` and
  `app/wallet.yaml`, a field on `App` beside `ridesField`, read by `App.isFloorApp()`. `uninstall`
  asks the running app. An author's own floor is their app row saying so.
- `ShadeAvatar.yaml` and `SandboxAvatar.yaml` author the two floor apps (R2).

**R7 — The Exchange pack is the works and the sale.**
- `LineKeeperMixin` → **`AppWorksMixin`** (`lib/augmentation/AppWorks.ts`, `Mixins.AppWorks`,
  `MixinApi.isAppWorks`): `worksRefusal(app)` and `sell(sale)`. `readLine`, `fileLine`,
  `closeLine` and `LineRecord` are deleted. It keeps no lines, so it cannot keep the name.
- `ExchangeWorks = AppWorksMixin(Idea)`. `RegistrarMixin`, `pathOf`, `isOwnPath`, `parseRecord`,
  `LINE_KIND` and the row's `registerPrefix` / `registerOwner` / `registerKind` go.
- `packages/content/exchange/content/kinds/line.yaml` is deleted; the pack declares no document
  kind.
- `exchange.worksPath` **stays**: it is still how the kernel finds the works without naming
  `/system/exchange`. `exchange.cutBase`, `cutRate`, `royaltyRate` stay.
- `Charge.reader` **stays**: it is how a card-only fare names the terminal, and R3 reads it.
- `pack.yaml` keeps its group and title extent (the Business row is appointed over it); its
  description is rewritten.
- With no works standing, a priced listing is still refused `no-exchange` and free ones install.

**R8 — A shade does not buy.** `quoteInstall` refuses a priced quote for an incorporeal body, in
the host's own words (`getRevocationReason()`, the wording `requiresEmbodied` gives `pay`), and
`renewDue` makes no attempt for one: the subscription reads lapsed until the player has a body.
*Reasoning:* the owner's 2026-10-01 ruling already says a ghost cannot spend; and under R2 a shade
that paid would hold a license its next body never sees (lens 3a: money gone, license gone). A
free install by a shade works. `apps` help says it (P9).

**R9 — Names.**

| name | checked against | verdict |
|---|---|---|
| `HasLineMixin` (kept) | the requirements' sentence *every player has a line*; `HasInteractiveMixin` | still true with no line object; a rename would touch every `isHasLine` site for no gain |
| `getLine` | `Positioned.getLine`, `LineEnd.getLine` | **retired** — it was a third meaning of one method name |
| `presentCredential` | `rg presentCredential`, `presentsKey` (`credential.md`, a lock/key predicate) | free; reads beside `getCredential` / `ensureCredential` |
| `AppWorksMixin` | `rg AppWorks` (none); `AppStore` (the catalogue); testbed's `works` Business | free |
| slice `Line` | the six shipped slice names | free |
| `floor` (App field) | `ground.md`'s floor is a `Location`'s, minted, never a field named `floor` on an Idea; the build greps `floor:` under `content/**/idea/app/` | free on `App` |
| `AetherLine` | — | **retired**, not reused |

**R10 — No gate moves.** Under *W9 gates*.

**Superseded:** D1 (→ R1), D2's `openLine`-clones-a-line and `setAppUser` (→ R1, R5), D4's
*presenting through the pool* (→ R3, R4), B6 (→ R7: there is no record to close;
`PersistableApi.deleteAllFor` removes the snapshot), B11 (→ R2). **B1 stands:** carriers are still
derived, never tracked.

### W9 substrate (supersedes N1, N5, N6, N8 and N17's `floorApps`)

| # | item | ledger row or *genuinely new* |
|---|---|---|
| N1′ | `HasLineMixin` composes `AetherHostMixin` + `CredentialWalletMixin` and carries the purchase, renewal and store methods | reuse: both mixins unchanged in concept; **retires** `AetherLine` |
| N5′ | `AppWorksMixin` (renamed, two members) | reuse of the `TravelNode` kernel↔pack shape; **retires** `LineKeeperMixin` |
| N6′ | `ExchangeWorks = AppWorksMixin(Idea)` | the works' state and the sale; **retires** its register |
| N8′ | — | kind `line` **retired**; the body's snapshot does its job |
| N20 | `CredentialWallet.presentCredential(kind, reader)` | **genuinely new** hook, two behaviors (a bearer instrument's default; the character's override). Searched `lib/credential`, `lib/lock`, `BankingLogic` for a present/show method: only `lineShownTo`, which it replaces |
| N21 | fork slice `Line` | reuse: the `Contacts` slice shape on `ForkableMixin` |
| N22 | an asynchronous slice applier in `ForkableMixin.applyForkedState` | generalizes the shipped protocol; no second path |
| N23 | `floor` on `App` rows; `installedApps` on the three avatar rows | row fields on existing classes; **retires** `floorApps` and the line row |

No new class, Api, logic singleton, collection, document kind, verb or reason code family. Net
substrate falls: one class, one row, one document kind, one protocol's three members, one
`TemplatePaths` entry.

### W9 host placement

| item | host | what composing it claims |
|---|---|---|
| `AetherHostMixin` | `Avatar`, through `HasLineMixin` | every player body hosts apps. All four mean it (R2). No device and no NPC composes it |
| `CredentialWalletMixin` | `Avatar` (through `HasLineMixin`), `PaymentCard`, `Key` | every player body holds aether credentials. Each other `isCredentialWallet` asker was checked against an Avatar answering yes (grounding) |
| kind `license` | `HasLineMixin.defaultCredentialKinds` | a card or a key never holds one |
| `presentCredential` | `CredentialWalletMixin` | every wallet can be asked to present; the bearer instruments answer with what they hold, the character answers through reach. Not a quiet no: both behaviors are common |
| `forkSlice_Line` | `HasLineMixin` | every player body can be forked from; `Avatar` already composes `ForkableMixin` |
| `floor` | `App` | one of every app's rows says yes or no; two say yes |
| `installedApps` defaults | the three avatar rows | content |
| `_works` (weak, runtime) | `HasLineMixin` | every player body may find the works; `null` with no exchange pack |
| `worksUp` | `ExchangeWorks` | one singleton |

**Guard test.** One new narrowing exists and is written down as a finding, not hidden: R8 asks
`MixinApi.isIncorporeal(me)` before a priced sale. It does not re-narrow the host set of the
mixin (a shade has a line and installs free apps); it applies the shipped *a ghost cannot spend*
rule at the one place this build spends without the `pay` verb. If the owner would rather a shade
buy, O1 is the conversation, and R8 is one condition to delete.
**Quiet-no test.** `presentCredential` answers `undefined` for a character with no working
carrier, which is the rule itself. `isFloorApp()` is false on most apps and true on two: it is
the floor's definition, as `ridesField` is.

### W9 surface changes, by kind

- **Mixin methods.** `HasLineMixin`: R5's list, `presentCredential` (override), `forkSlice_Line`,
  `mergeSlice_Line`; minus R5's retired list. `CredentialWalletMixin`: + `presentCredential`.
  `AetherHostMixin`: − `getAppUser`, `setAppUser`. `ForkableMixin.applyForkedState`: return type
  `void | Promise<void>`.
- **Protocols.** `AppWorks` (implementer `ExchangeWorks`; asker `HasLineMixin` only). `LineKeeper`
  is gone.
- **Value classes.** `LineReach` loses its `line` member and `LineHost` type: `ok()` is
  `through.length > 0 || byNature`. `LicenseCredential` is unchanged.
- **Documents.** Kind `line` is gone. `app-listing` is unchanged.
- **Fields.** `App.floor` (authored). `HasLineMixin._works` (weak) and `_renewalTried` (runtime).
- **The command layer.** No view changes. `apps` help gains one sentence (R8). Controllers:
  `AppsControllerBase.lineFor` returns the giver; `WalletApp.getWallet()` returns its host (the
  person); `WalletShowController`, `AppsInstallController`, `AppsListController` call the same
  methods on the giver.
- **Readers of the host.** `AetherHosted.whereFor` and `sourceShown` (`CommandLogic.ts:2754`) read
  `getHost()`; `ForumsMixin.getOperator` and `CalendarAppMixin.getOperator` return `getHost()`;
  `collectHostedAppDefsImpl` and `carriesFor` read the giver's `getHostedApps()`.

### W9 retired list (exact)

**Files deleted**
- `packages/server/src/mud/platform/idea/AetherLine.ts`
- `packages/content/platform/content/platform/idea/line.yaml`
- `packages/server/src/mud/lib/augmentation/LineKeeper.ts` (replaced by `AppWorks.ts`)
- `packages/content/exchange/content/kinds/line.yaml`
- `packages/server/src/mud/lib/augmentation/__tests__/AetherLine.keep.test.ts`
- `packages/server/src/mud/lib/augmentation/__tests__/AetherLine.purchase.test.ts` (its cases
  move to `HasLine.purchase.test.ts`)

**Members deleted**
- `HasLineMixin`: `getLine`, `openLine`'s clone (`standLine`, `_line`, `_opening`), `lineKey`,
  `lineShownTo`.
- `Avatar.lineKey` (`lib/character/Avatar.ts:833`); the `getLine()?.keep()` backstop in
  `Avatar.save` (`:936`); `SandboxAvatar.lineKey` (`platform/agent/sandbox/SandboxAvatar.ts:58`).
- `AetherHostMixin`: `getAppUser`, `setAppUser`, `_appUser`.
- `LineKeeper`: `readLine`, `fileLine`, `closeLine`, type `LineRecord`.
- `ExchangeWorks`: `RegistrarMixin`, `pathOf`, `isOwnPath`, `parseRecord`, `readLine`,
  `fileLine`, `closeLine`, `LINE_KIND`.
- `LineReach.line`, type `LineHost`.
- `TemplatePaths.line` (`lib/paths.ts`); `Mixins.LineKeeper`, its `_mixinRefusal` word and
  `MixinApi.isLineKeeper` (renamed, not doubled).
- `PerceptionLogic.pushHosted`'s reach condition (`:1815–1821`); the `reader`-first block in
  `reachableCredential` (`BankingLogic.ts:1329–1332`).

**Rows and fields deleted**
- `works.yaml`: `registerPrefix`, `registerOwner`, `registerKind`.
- `floorApps` everywhere, and its entry in `scripts/check-template-census.ts:288`.

**Doc lines rewritten** (W9d): `docs/subsystems/exchange.md` (§ *The pieces*, § *Persistence*,
every *filed* / *register* sentence), `persistence.md` § *Avatar on the spine* (the paragraph at
`:1027` that names the `line` document), `aether-devices.md`, `credential.md`, `comms.md`,
`sandbox.md` (the slice list gains `Line`, fork-only), `mortality.md` (the shell slices a shade
carries), `content-packs.md` (the exchange pack's blurb).

**Survives, with its reason**

| survivor | why |
|---|---|
| `HasLineMixin`, `LineCarrierMixin`, `LineReach` | the reach is right; the owner kept it |
| `HasLineMixin.appRefusal`, the dispatcher gate | already the explicit check |
| `AppWorksMixin`, `ExchangeWorks`, `exchange.worksPath` | the works' state and the sale are the pack's own |
| the Exchange `Business` row, the pack's group and title | the sale's cut lands there |
| `Charge.reader` | names the terminal for a card-only fare (R3) |
| `LicenseCredential`, kind `license`, the `app-listing` fields | the purchase is unchanged |
| `MessagesApp`, `BankApp`, `BankingApi.bankFor`, the `which` section, every reason row | unchanged |
| the keychain duplicate beside the brass `Key` | the owner's ruling; the locks build retires it |

C2: no survivor is a second head. Every reader that used `lineShownTo` or the pool's condition
uses `presentCredential`; every caller of `getLine()` uses the person.

### W9 reachability wiring (supersedes four rows)

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the line's apps | `dm`, `pay`, `calendar`, … | each app class's `self`, pushed onto the hosting person by `hostApp` | `installedApps` on the avatar row, then the snapshot | the template phase at clone; `materialize` at a returning login; the `Line` slice at a fork | none new |
| a purchase | `apps install` | `HasLineMixin` `self` | listing fields; `exchange.*` settings | the works via `exchange.worksPath`, found in `openLine` | `--yes`, unchanged |
| a credential presented | `go` through a locked door, `pay`, `buy`, `teleport` | unchanged | `credentials` on the snapshot | with the body | — |
| the works | (none; staged) | — | `ExchangeWorks.worksUp` | the singleton | — |
| the line's record | — | — | the body's `holder_snapshots` record | `PersistableApi.materialize` | — |

⚠ The links that fail silently if missed:
- **`installedApps` left off `PrimaryAvatar.yaml`**: a new character has no apps and no `dm`. The
  loadout test asserts the four.
- **The floor left off the shade's or the wire body's row**: such a body cannot talk if its fork
  does not land.
- **A `setInstalledApps` that the restore applier does not await**: apps appear a tick late and
  the first command misses them. W9a's restore test types a command immediately.
- **`captureHostOf` missing after a sale**: a crash between the ledger write and the next autosave
  leaves a paid player without the license. The purchase test destroys and re-materializes the
  body right after `install`.
- **The exchange pack absent from the root `package.json`**: no works, so a priced listing is
  refused `no-exchange` (loud) and `worksRefusal` is never asked (silent). Step 9 catches it.

### W9 gates

The branch passes all 124 `lint:family` gates before W9. None may rise.

| gate | now | W9's effect | how it is kept |
|---|---|---|---|
| `lint:mixin-clusters` | **43 / 43** | `HasLineMixin` grows by ~20 members | They are one co-use cluster by construction: `appRefusal` joins reach to licenses, `buy` joins reach (`makers`) to install. W9b runs the gate before anything else is touched. ⛔ If it reports a split, that is P13's evidence that the store half is a second concept: stop the wave and re-plan in place; do not raise the ceiling |
| `lint:lib-statics` | 334 | code moves from `platform/idea/` into `lib/augmentation/` | No static method is added: `defaultCredentialKinds` is a static field, and the module helpers (`keyOf`, `refused`) stay unexported functions as `appKeyOf` is in `AetherHost.ts` |
| `lint:silent-catch` | 1006 | falls: `fileNow`'s two catches and `findKeeper`'s register path go | re-pin at the measured count |
| `lint:floating-promises` | 179 | falls or holds: `keepSoon` and `fileNow`'s `void` go; every `captureHostOf` is awaited | re-pin |
| `lint:act-nulls` | 169 | falls: `getLine`, `lineKey` ×3, `lineShownTo`, `getKeeper` go | re-pin |
| `lint:data-ideas` | 10 / 10 | `App` gains a field and stays what it is; `AetherLine` was never counted | holds |
| `lint:closed-vocabularies` | 3 | `LICENSE_KINDS`, `LINE_MANIFESTATIONS` unchanged | holds |
| `lint:reason-rows` | 967 unrowed · 570 legacy | R8 words its refusal from the host; if a code is needed it ships with its row | holds |
| `lint:instanceable` | — | the line row and class leave together; no row names a deleted class | grep `/platform/idea/line` and `AetherLine` across `packages/content` (B4) |
| `lint:mixin-names` | — | `Mixins.LineKeeper` → `Mixins.AppWorks` | one constant renamed |
| `lint:document-kinds`, `lint:untitled` | — | one kind fewer; `/system/exchange/lines` no longer written | fall |
| `lint:boundary-roles` | commons 44 | `ExchangeWorks` declares no role today and gains none | holds |
| `lint:wire-content` | 117 | no new content-naming drive file | holds |
| the field snapshot (`wiki-spoiler-fields.snapshot.test.ts`) | — | `App.floor` appears; `AetherLine`'s fields leave; `Avatar` shows `installedApps`, `credentials` | regenerated and read, not blindly accepted |

### W9 waves

Each ends at a commit with `pnpm test:near`, the `tpa` and `exchange` packs' vitest and
`lint:family` green. `pnpm test` runs once more at code-complete, after W9d.

#### W9a — Presenting is asked, and a slice may be asynchronous (additive)

*Goal:* the two general pieces exist and are used; behavior does not change. *Decisions:* R3, R2's
applier.
- `lib/credential/CredentialWallet.ts`: `presentCredential` (default `getCredential`).
- `Lock.opensFor`, `reachableCredential`, `FastTravel.ride` call `presentCredential`. While the
  line object still exists they reach it as today (through the pool and `lineShownTo`), so every
  existing test passes unchanged.
- `lib/persistence/Forkable.ts`: `applyForkedState` returns the appliers' promises;
  `PersistableLogic.forkRuntimeState` awaits; `mergeRuntimeState` throws a typed error on a
  promise.
- *Acceptance:* `CredentialWallet.test.ts` gains the default; a `Forkable` unit test with one
  asynchronous applier (the fork is complete when `forkRuntimeState` resolves) and one
  allowlisted asynchronous merge (throws); `sandbox.crossing.test.ts` and `Shade.composition.test.ts`
  unchanged and green.
- *Commit:* `refactor(credential): W9a presenting is asked of the wallet; a fork slice may be async`.
- ✅ **Done** (d465bb16f).

#### W9b — The flip: the character hosts and holds

*Goal:* no line object. *Decisions:* R1, R2, R4, R5, R6, R8. One commit, because a half-moved host
is two homes for one app (B4).
- `lib/augmentation/HasLine.ts`: composes the two mixins; R5's members; the `presentCredential`
  override; the `Line` slice; `openLine` without a clone; `captureHostOf` after a sale.
  `lib/augmentation/AetherHost.ts`: R5's removals. `lib/augmentation/LineReach.ts`: no `line`.
- `lib/character/Avatar.ts`: the chain is unchanged in order (`HasLineMixin` where it is);
  `lineKey` and the `save` backstop go. `SandboxAvatar.ts`: `lineKey` goes.
- `platform/idea/App.ts`: `floor`, `isFloorApp()`. `WalletApp.ts`: `getWallet()` returns the host.
- `PerceptionLogic.ts` (R4); `CommandLogic.ts` (`sourceShown`, `carriesFor`,
  `applyHostedAppDeltaImpl`, `collectHostedAppDefsImpl`); `CommandGiver.ts:1475`
  (`giver.hasRenewalDue()`); `AetherHosted.whereFor`; `Forums.ts:63`; `CalendarApp.ts:46`;
  `BankingLogic.ts` (`reachableCredential`, `issuedPaymentCredential`, `bankForImpl`);
  `Lock.addToKeychain`; `AppsControllerBase.ts`, `AppsInstallController.ts`,
  `AppsListController.ts`, `WalletShowController.ts`, `TeleportController.ts:443`.
- TPA pack: `FastTravel.ts` `:295`, `:510`, `:590`.
- Content: `PrimaryAvatar.yaml` (four apps), `ShadeAvatar.yaml` and `SandboxAvatar.yaml` (the
  floor), `app/messages.yaml` and `app/wallet.yaml` (`floor: true`); delete `idea/line.yaml`;
  `apps.yaml` help (R8). `scripts/check-template-census.ts:288` drops `floorApps`.
- Delete `platform/idea/AetherLine.ts`, `TemplatePaths.line`.
- B4: grep `getLine()` (keeping `Positioned` and `LineEnd`), `AetherLine`, `lineShownTo`,
  `getAppUser`, `floorApps`, `keepSoon`, `/platform/idea/line` across `packages/` and `e2e/`.
- *Tests rewritten:* `AetherLine.purchase.test.ts` → `HasLine.purchase.test.ts` (same cases on the
  person; + a shade is refused a priced install and installs a free one; + destroy and
  re-materialize straight after a paid install finds the license); `AetherLine.keep.test.ts` →
  `HasLine.persistence.test.ts` (capture, destroy, materialize: apps, clearance, keychain, license
  and a lapse intact; an uninstalled Calendar stays uninstalled; a guest captures nothing; a
  command typed straight after restore finds its app); `LineReach.test.ts`; `Phone.line.test.ts`;
  `Comms.test.ts`; `Comms.held.test.ts`; `DmController.test.ts`;
  `CommandGiver.hostedUpdate.test.ts`; `command-which.line.test.ts`; `mql.reachable-seed.test.ts`
  (the person and their apps are in the pool with no carrier); `bankFor.test.ts`;
  `credential.ladder.test.ts`; `Avatar.loadout.test.ts` (the four from the row; the payment link
  relinked); `AppsController.test.ts`; the TPA pack's `RegisterController.test.ts`,
  `tpa-identity-binding.integration.test.ts`, `tpa-fare.integration.test.ts`,
  `mana-ride.integration.test.ts`; the field snapshot.
- *Tests added:* a lock test for the D4 edge (keychain entry, no brass key: opens with a working
  phone, stays shut with a dead one, opens with the brass key either way);
  `Shade.composition.test.ts` gains the `Line` slice (a shade minted from a body with Goodkin's app
  and a registered stop has both, and the floor without the fork); `sandbox.crossing.test.ts`
  gains the same for a wire body and asserts the exit merges nothing of it back.
- *Acceptance:* the list above green; `lint:mixin-clusters` still 43; `rg AetherLine packages`
  returns only this plan's history.
- *Commit:* `refactor(aether): W9b the line is the character's — apps and credentials on the body's snapshot, forked to its other bodies`.

#### W9c — The Exchange pack is the works and the sale

*Decision:* R7.
- `lib/augmentation/AppWorks.ts` replaces `LineKeeper.ts`; `lib/mixin.ts`, `api/mixin.ts`.
- `packages/content/exchange/src/idea/ExchangeWorks.ts`, `works.yaml`, `pack.yaml`; delete
  `content/kinds/line.yaml`.
- `ExchangeWorks.test.ts`: the register cases go; the works and the split arithmetic stay.
- *Acceptance:* the pack's vitest; `lint:document-kinds`, `lint:untitled`, `lint:mixin-names`;
  `rg "LineKeeper|readLine|fileLine|closeLine|registerPrefix" packages/content/exchange
  packages/server/src` is empty.
- *Commit:* `refactor(exchange): W9c the pack keeps the works and the sale — the register of lines retired`.
- ✅ **W9b + W9c done, as ONE commit** (ad66fde8c) — `HasLine` imports `AppWorks`, so neither
  lands alone (B18). Notes for the reader who has forgotten:
  - `mixin-clusters` held at 43: the store half and the reach half are one cluster, as R-gates
    predicted.
  - The typing gotcha: `HasLineMixin` over an abstract base needs an abstract construct-signature
    constraint (`LineBase = abstract new (...) => Stuff & AetherHost & CredentialWallet`); the
    `MixinConstructor` union drops a base's members. Avatar composes the two mixins deeper in its
    chain (`NamedMixin(AetherHostMixin(CredentialWalletMixin(ShelledCharacter)))`).
  - A private `tell` clashed with comms' public `tell` and collapsed Avatar's type — `tellSelf`.
  - The shade's `Line` slice and the no-merge-back case are proved in
    `HasLine.persistence.test.ts` (with a real capture → materialize round trip over the PM fake)
    rather than `Shade.composition.test.ts` (B19); the Forkable census gains `Line`.
  - `bankFor` lost a redundant `isAetherHost` narrowing (a `HasLine` is the host).
  - `mql.reachable-seed`'s carried-host-descent case is deleted: a carrier hosts nothing and
    `pushHosted` is actor-only again (R2).

#### W9d — Drive, walk, docs

- **Wire.** `the-exchange.wire.test.ts`: `lineIdOf()` goes; step 6 stages
  `stage('#<the subscriber's own body id>', 'setLicenseTerm', 'testbed-plus', 0)`. Step 9 is
  unchanged (`setWorksUp` on the works). No other step's commands change: steps 1–5, 7, 8, 10–12,
  14 and 16 assert player-visible text that W9 does not alter.
- **Step 15 (restart) staging.** The record is the body's snapshot now, so the step proves the
  snapshot: before `restartWorld()` the step 5 player has bought (captured at the sale), the step
  4 player has installed Goodkin's app and the step 10 player has registered (both captured by
  the graceful stop), and one player has uninstalled Forums. After: the license (reinstall still
  free), Goodkin's app, the clearance (it still rides), the lapse, the keychain entry — and Forums
  still absent, four-not-eight apps. B2: make it fail once by asserting Forums present.
- **Step 13.** ⚠ **The owner waived the shade half** (2026-11-29: *"waive the shade half, keep
  driving the rest"*). The waiver stands. W9 changes what that half would exercise (a shade's apps
  now arrive by the fork the drive found suspect), so its unit cover is named:
  `Shade.composition.test.ts`'s `Line` slice case and the floor-without-fork case. The guest half
  stays unit-proved, as the drive record says.
- **Soak** (`the-exchange.soak.wire.test.ts`): S1 is unchanged in commands; its subscriber is
  offline across the month, so the renewal at login reads the snapshot's `paidThroughS`.
- **Walk** (`e2e/tests/the-exchange-walk.spec.ts`): unchanged.
- **Docs:** the *Doc lines rewritten* list above.
- *Commit:* `test(exchange): W9d the drive on the snapshot; the docs say whose the line is`.

### W9 review questions

| | answer |
|---|---|
| **P1** | *W9 substrate.* The generalization deletes its specific: `presentCredential` replaces `lineShownTo` and the pool condition; the snapshot replaces the register; one protocol loses three members |
| **P2** | *W9 host placement* |
| **P3** | A sale that does not clear is refused; a capture on a body that keeps nothing is a skip (`optedOutOfPersistence`); an asynchronous applier on the synchronous merge path throws, typed |
| **P4** | The TPA pack reaches the kernel through `MixinApi.isHasLine`; the kernel reaches the pack through `MixinApi.isAppWorks`. No `?.()` |
| **P5** | The character decides (`quoteInstall`, `appRefusal`, `presentCredential`); controllers render |
| **P6** | No class persists by itself: the line's state is two declared fields on a body that already keeps a record; a guest, a shade and a wire body keep none |
| **P7** | The works by the setting's path at `openLine`; nothing joins the boot roster; no search |
| **P8** | R9 |
| **P15** | No new fork is imposed on a player; no option is added |

| item | P9 | P10 | P11 | P12 | P13 | P14 |
|---|---|---|---|---|---|---|
| N1′ `HasLineMixin` hosts and holds | ✓ nothing a player types changes | n/a | ✓ | ✓ `getLine()` and its callers are gone, not aliased | ✓ R5's sentence | ✓ |
| N20 `presentCredential` | ✓ a refused door or ride names the carrier, as built | n/a | ✓ this is its point: no reader branches on *is this wallet a person* — every wallet is asked the same call | ✓ not a synonym for `getCredential`: one is the holder's read, one is what a reader is shown | ✓ on the mixin that holds credentials | ✓ it presents nothing a player did not carry |
| N21 slice `Line` | n/a | n/a | ✓ | ✓ the shipped slice protocol | ✓ on the mixin whose state it carries | ✓ fork-only; nothing returns unseen |
| N22 async applier | n/a | n/a | ✓ | ✓ one `applyForkedState` | ✓ `ForkableMixin` is the protocol | ✓ the fork is complete when its promise resolves |
| N23 `floor`, row defaults | ✓ the `app-floor` refusal and `apps` help name it | ✓ row fields, no new Idea | ✓ | ✓ replaces `floorApps` | ✓ on `App`, with `ridesField` | ✓ |
| N5′ `AppWorksMixin` | ✓ `works-down` names it | n/a | ✓ | ✓ a rename, the old name deleted | ✓ works and sale only | ✓ |
| R8 a shade does not buy | ✓ `apps` help says it; the refusal is the one `pay` gives | n/a | ✓ | ✓ the shipped rule, not a new one | ✓ where the sale is quoted | ✓ a refusal, never a silent skip — a lapsed subscription says so |

### W9 risks

- **W9.1 — `HasLineMixin` is large** (about thirty members). It passes P13 by its sentence and must
  pass `lint:mixin-clusters` as one cluster. If the gate splits it, the wave stops (see *W9 gates*).
- **W9.2 — The shade depends on the fork.** The drive's step 13 finding (a killed player on *a
  human … in good flesh*, no aether by nature) was outside this build while the shade opened its
  own line; after W9 a shade's apps beyond the floor arrive by `mintShadeFrom`'s fork. The floor is
  on the row so `dm` never depends on it; the rest is unit-proved. If the finding is a real defect
  in the live mint, a shade shows the floor only, which is honest and visible in `apps`.
- **W9.3 — The restore applier and an asynchronous setter.** `setInstalledApps` returns a promise;
  master restored a phone's apps through the same setter, so the applier is believed to await it.
  W9b's persistence test proves it before anything else is built on it.
- **W9.4 — Public issuer surface on the body.** `ensureCredential` and `installApp` are public
  methods on a player body, as they were on the line a call away (`getLine()`). Exposure is
  unchanged; a participant contract on them is the security build's, left as found.
- **W9.5 — `wallet freeze`** narrows its argument with `isCredentialWallet`; a character now
  answers yes. W9b reads the view's scope and adds a test that the verb still means a card.
- *Risks & opens* **R2** (*a missed `keep()`*) and **R4** (*two live bodies*) are closed by decisions R1 and R2 here.

### Open for the owner

- **O1 — What a shade changes on its line does not come back with it.** A free app installed or a
  TPA stop registered while dead is on the shade only; re-embodiment and a dead player's next
  login both start from the body's snapshot. This is how every forked slice behaves today (a
  contact added while dead is lost the same way), and W9 follows it. A general *what a shade
  changed returns with it* is a mortality change with its own questions (which slices, at sign-out
  as well as at the return), not this build's. Until then R8 keeps money out of it. Is "as found"
  acceptable for this build?
- **O2 — The calendar is on the snapshot and is not forked** (grounding). A shade and a wire body
  see an empty calendar today. It is one `Contacts`-shaped slice if wanted; W9 does not add it.

---

## Reachability wiring

> ⚠ W9 supersedes the rows *the line's apps*, *a purchase*, *a carrier* (B1: there is no delta
> hook) and *the line's record* — see *W9 reachability wiring*.

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the line's apps | `dm`, `pay`, `calendar`, … | each app class's `self`, pushed onto `getAppUser()` by `hostApp` | `installedApps` on the line row / the filed record | `openLine` at `Avatar.onCreate` clones `TemplatePaths.line` | none new; `requires: AetherHostMixin` leaves `apps.yaml` |
| `apps` | `apps`, `install`, `uninstall` | `HasLineMixin` `self` | listings in `content/apps/` | `AppStore` (`load: whole`, on first read) | `app` is `type: string`, named by `appNamed` |
| a purchase | `apps install` | as above | listing `price`/`license`/`publisher`; `exchange.*` settings | keeper via `exchange.worksPath` → `StuffApi.singleton` | `--yes` declared in the view (`lint:view-keys`) |
| a lapse | any app verb | the dispatcher's app gate | `license` record on the line | with the line | — |
| the works | (none; staged) | — | `ExchangeWorks.worksUp` | the keeper singleton | — |
| a carrier | — | `_gainCarrier` from the containment delta | `manifestsAs` on the carrier row | when the good is moved onto a person (restore included) | — |
| the travel card | `teleport` | the kernel verb, unchanged | `class: /system/tpa/thing/TravelCard` | `procure card` clones it | — |
| Goodkin's app | `bank` | `BankApp` `self` | `corpo/goodkin/idea/app/goodkin` + `apps/goodkin` | installed from the store | `bank` arg `type: string`, optional, preposition `at` |
| the line's record | — | — | kind `line` (declared by the pack) | `readLine(lineKey())` in `openLine` | — |
| `which` through | `which` | unchanged | `lineReach` | — | unchanged |

⚠ The three that fail silently if missed: the exchange pack absent from the root `package.json`
(no keeper: lines never file, and only the restart step shows it); a `keep()` missing after a
mutating act (same symptom); `manifestsAs` left off a carrier row (the default must be a parse
refusal on a `LineCarrier` row, not a quiet `known`).

---

## Acceptance-criteria coverage

| AC | waves | proved by |
|---|---|---|
| 1 your line, every carrier | W2, W6 | drive 1, 7, 8 |
| 2 installing is buying, refusals first | W5 | drive 4, 5, 6; unit ledger-count test |
| 3 the floor holds | W2 (uninstall), W4 (works) | drive 3, 9 |
| 4 the Exchange is the record | W3, W4 | drive 10, 12, 15 |
| 5 the phoneless are never stranded | W3 | drive 11 |
| 6 where a verb comes from | W2 (refusals), W6 | drive 2, 8 |
| 7 Goodkin's app is rows | W7 | drive 4 |
| 8 NPCs unchanged | W2, W3 (no NPC composes `HasLine`) | drive 14; the employment and retail suites untouched |
| 9 a restart loses nothing | W4, W5 | drive 15 |

Nothing unmapped.

---

## Test & gate strategy

**Unit / integration** — named in each wave. Kernel tests need no pack: a line with no keeper is a
session line. The pack's vitest covers the register, the works and the split.

**The blocking drive** — two files.
`packages/wire/tests/the-exchange.wire.test.ts` stands in the testbed and names no locality or
firm. `packages/wire/tests/aether-devices.dirty.wire.test.ts` already names shipped content; its
device steps are rewritten for this build and it takes the content steps, so
`lint:wire-content`'s ceiling does not move.

| step | pace · assertion | file | how it is staged |
|---|---|---|---|
| 1 a new player's line | instant · player | scaffold (store rows: test listings); content (Broadcast, Goodkin listed) | `standIn` |
| 2 where a verb comes from | instant · player | scaffold | — |
| 3 the floor | instant · player | scaffold | — |
| 4 a free install from a pack | instant · player | content: `apps install goodkin`, statement, transfer to a second player, `deposit` refused. Scaffold: `testbed-teller` + a second teller row → `bank-which`, `at` | `fundedAccount` |
| 5 buying an app | instant · staged | scaffold, `testbed-notes` | `fundedAccount(handle, n)`; the unfunded player is a second `standIn` |
| 6 a subscription lapses | instant · staged | scaffold, `testbed-plus` | ⚠ install funded; transfer the balance away; `stage('#<line id>', 'setLicenseTerm', ['testbed-plus', <past>])`; `program` → `license-lapsed`; fund; `apps install testbed-plus` → one settle, the maker's statement moves again. The line's id is read the way the aether-devices drive reads a pocketed phone's |
| 7 a new phone | instant · player | scaffold: `hand` a second phone, `dm`, both batteries fall, drop one. Content: the Meridian bought at the general store | `hand` |
| 8 a dead phone | instant · player | scaffold: `switch phone off` (player), and `stage` the battery flat for the *dead* wording | `stage('#<phone id>', 'setCharge…')` as the aether-devices drive does |
| 9 the works go down | instant · staged | scaffold | `stage('/system/exchange/idea/works', 'setWorksUp', [false])`, then `[true]` |
| 10 clearance on the line | instant · player | content (a Terminus terminal) | — |
| 11 the phoneless ride | instant · player | content (Tootie's window) | battery staged flat |
| 12 keys | instant · player | content (the dorm) | — |
| 13 a guest and a shade | instant · player | scaffold | the guest login; the shade as the mortality drive stages one |
| 14 NPCs untouched | instant · player | content (Dave's bar) | — |
| 15 ⭐ a restart | instant · staged | both files, one `restartWorld()` each | scaffold: Goodkin-free checks — the license, the lapse, the installed set. Content: Goodkin's app, the clearance, the keychain entry |
| 16 light and look | instant · player | content | — |

**Seams this build owes:** none in the harness. Two stageable setters on game objects
(`AetherLine.setLicenseTerm`, `ExchangeWorks.setWorksUp`) ride the existing `stage` route.

**The soak drive** — `packages/wire/tests/the-exchange.soak.wire.test.ts`, S1 (`span`): a game
month with the subscriber offline, one renewal at login with the royalty; then emptied, a lapse; no
double charge. Its staged twin is step 6 plus the W5 unit arithmetic.

**B2:** each checkpoint is made to fail once (a wrong carrier name, an un-drained account in step
6, the works left up in step 9) before the drive is trusted. **B3:** the walk covers steps 1, 2,
5, 8 and the `which` card's greyed section.

**Suite:** `pnpm test` once at code-complete and once at `/finalize`; between, `test:near`, the
`tpa`, `exchange` and touched packs' vitest, and `lint:family`.

---

## Risks & opens

> ⚠ W9 closes R2 and R4 and adds W9.1–W9.5 — see *W9 risks* and *Open for the owner*.

- **R1 — Step 6 and S1 disagree as written.** S1 has a funded subscription renew by itself; step 6
  has a term end and read lapsed with no mention of funds. The plan takes S1 as the rule (a due
  subscription renews at first use if the account covers it) and runs step 6 on the unfunded
  branch. If the owner wants renewal to be manual only, `renewDue` loses its three call sites and
  S1 changes; nothing else moves.
- **R2 — A missed `keep()`** is silent until a restart. Mitigation: the six sites are listed in
  W4, each has a unit test that reads the filed record, and `Avatar.save()` keeps the line as a
  backstop.
- **R3 — The W2 flip is wide.** It touches the dispatcher, the containment delta, comms and four
  content rows in one commit, because a half-moved host is two homes for one app. W1 is additive so
  the flip is the only large diff.
- **R4 — Two live bodies of one player.** A sandbox wire body stands while the field avatar is
  parked; two lines would write one document. The plan: a sandbox body's `lineKey()` is `null`
  (it reads nothing and files nothing). The build confirms against `docs/subsystems/sandbox.md`
  which body classes exist and overrides on each; if a sandbox body must show the player's real
  apps, stop and ask.
- **R5 — The split's numbers** are placeholders (D6).
- **R6 — "A new credential kind is rows" is not delivered.** Requirements § Placement and lens 2
  say a new credential kind an institution issues is rows. Kinds are a closed TypeScript union
  today and `license` is added as code. No drive step or acceptance criterion exercises a row-made
  kind, so nothing is built for it; the gap is named here and in *Deferred seams*.
- **R7 — `renewDue` in the dispatcher** runs only when a license is due, so the common path adds
  one synchronous read. If it shows in `call-security-performance`, move the attempt to `openLine`
  and `apps` only.
- **R8 — The born-with travel floor** is applied at mint. A line restored from its record keeps
  the floor it was minted with; whether a later change to `fasttravel.bornWithNodes` should reach
  existing lines is not designed. Left as found.
- **R9 — `apps` stays in category `device`** to avoid a view move; the directory is now a slight
  misnomer.
- **Stop and ask** only for R4's second case, or if `AetherHostMixin` turns out to have a composer
  this survey missed.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| the Exchange's Terms as a document its committee posts | the three `exchange.*` settings read in `ExchangeWorks.sell` | aether-devices-slate § 12.2a |
| a corpo publishing a **paid** app | `sell`'s publisher-account lookup | § 12.2a |
| a credential kind made of rows | `Credential.mint` / `fromData` | § 12.3 |
| cutting a line, delisting an app | `AppWorks` (W9 R7; was `LineKeeper`) — a `lineRefusal` — and `AppStore` | § 12.9 |
| the works on the grid | `ExchangeWorks.isWorksUp` becomes a derived read | § 12.4 and the power-generation build |
| aether locks and the fob | `Lock.opensFor` passes itself as the reader to `lineShownTo` | lock-slate |
| retiring the duplicate keychain entry | `Lock.addToKeychain` | locks-requirements |
| the message-frame tooltip (*arrived through …*) | `LineReach.throughPhrase` | § 12.6 |
| an app degrading on a carrier that cannot show it | `LineCarrier.manifestsAs` | § 12.1 |
| `wallet grant` | `WalletApp` on the line | spending-grants-slate |

---

## Critical files

**For W9, read first:** `lib/persistence/Forkable.ts`; `platform/idea/api/PersistableLogic.ts`
(`:822–870` restore, `:1728–1800` fork and merge); `lib/social/Contacts.ts` (`:127`, `:163–179`, the
shape to copy); `platform/idea/api/ConditionLogic.ts` (`:1082–1116` `mintShadeFrom`, `:1188`
`reembodyImpl`); `platform/idea/api/SandboxLogic.ts` (`:85–95`, `:330–375`, `:460–472`);
`platform/agent/ShadeAvatar.ts`, `platform/agent/sandbox/SandboxAvatar.ts`; the three avatar rows
under `packages/content/platform/content/platform/agent/`; then `lib/augmentation/HasLine.ts` and
`platform/idea/AetherLine.ts` (what moves).

Read first, in this order:

1. `docs/requirements/the-exchange-requirements.md`; `docs/slates/engine/aether-devices-slate.md` § 12.
2. `packages/server/src/mud/lib/augmentation/AetherHost.ts`, `AetherHosted.ts`, `Augment.ts`.
3. `packages/server/src/mud/lib/comms/Comms.ts` (`:380–600`).
4. `packages/server/src/mud/platform/idea/api/CommandLogic.ts` (`:2745–3075` `which`;
   `:4860–4960` the containment delta; `:5140–5210` hosted-app deltas) and
   `lib/command/CommandGiver.ts` (`:630–660`, `:840–870`, `:1460–1500`).
5. `packages/server/src/mud/lib/character/Avatar.ts` (`:185–215`, `:1455–1550`).
6. `packages/server/src/mud/lib/credential/Credential.ts`, `CredentialWallet.ts`; `lib/lock/Lock.ts`.
7. `packages/content/tpa/` whole — the pack to copy — especially `src/lib/FastTravel.ts`
   (`:298`, `:520`, `:596–700`, `:880–965`) and `src/thing/TravelCard.ts`.
8. `packages/server/src/mud/lib/document/Registrar.ts`, `platform/idea/ShipRegister.ts`;
   `docs/subsystems/document-store.md` § *The register transport*.
9. `packages/server/src/mud/platform/idea/AppStore.ts`; `platform/idea/cmd/device/`;
   `packages/content/platform/content/platform/cmd/device/apps.yaml`.
10. `packages/server/src/mud/platform/idea/cmd/banking/Bank{ing,}ControllerBase.ts`;
    `packages/content/platform/content/platform/cmd/banking/bank.yaml`.
11. `packages/server/src/mud/platform/thing/Phone.ts`.
12. `packages/server/scripts/check-data-ideas.ts`; `packages/wire/tests/aether-devices.dirty.wire.test.ts`.

## Drive record

*(build time, 2026-11-29 — in progress; the drive is not yet green end to end)*

**Scaffold file** (`the-exchange.wire.test.ts`), best run (drive 7): steps **1, 2, 3, 6, 7, 8, 9, 15 pass**.
- Step 5 bought, licensed and reinstalled free; its leg check failed only because the
  publisher (the testbed works) also pays wages. It now reads the sale's own ledger rows;
  not yet re-run.
  ⭐ **Diagnosed statically (W9d):** reading only the sale's rows still gives the publisher
  7z, and that is right. `settle` hands every inflow to `withRepaymentSplits`
  (`BankingLogic.ts`), and the publisher has an open loan whose holder takes
  `round(inflow × share)` with the share clamped to ≥ 0.1 (`ContractLogic.repaymentSplitsForImpl`).
  So 8z × 0.1 → 1z goes to the lender in the same transaction. The leg is not wrong. The drive's
  expectation is: the drive run fixes step 5 to count the creditors' rider beside the
  publisher's leg (publisher + its creditors = 8), confirmed against the live ledger.
- Step 13 (the shade): ⚠ **finding, appears pre-existing and outside this build.** A
  player killed by `testharness body-kill` with a live session ends up on a body that
  reads *a human … in good flesh*, with no `which` and no aether by nature. That is the
  shade mint's fork (`ConditionLogic.mintShadeFrom` → `forkRuntimeState`), not the line.
  The guest half is unit-proved (the harness has no guest login).

**Content file** (`aether-devices.dirty.wire.test.ts`): not yet green.
- ⚠ **Pre-existing, found here.** Every name-addressed step (`dm Bophone`, `wave Bophone`
  across rooms) had been failing on master since the naming overhaul (11-23). `dm`
  reaches `~here` (the room's surface, not its people) and `~contacts` (people you keep),
  and this drive had not been run since. A and B now keep each other.
- ⚠ **Pre-existing, already reported to employment.** Tootie is not at her window (her
  shift call puts her on the Wharfside embankment), so X10 and X11 hand the travel card
  instead of `procure card`.
- The last two runs did not get through `beforeAll`. The first boot timed out at 840 s;
  the second world answered, then went silent on its first `look` (the NPC job-posting
  churn, under load).

**Walk** (`e2e/tests/the-exchange-walk.spec.ts`): written, not yet run.

**Step 13, the shade half: waived by the owner** (2026-11-29: *"waive the shade half, keep
driving the rest"*). The waiver carries through W9; its unit cover is named in W9d.

**Everything above is the drive of W1–W7.** W9 moves the record from the Exchange's register to
the body's snapshot, so steps 6 and 15 are re-staged (W9d) and the whole drive runs again after
W9c.

**W9 drive (2026-11-30), on the merged tree:**
- **Scaffold file: 9/9 green**, the restart included (Forums stays uninstalled across it:
  the body's snapshot, not the row). Step 5: publisher 7 + its lender 1 = 8, as diagnosed.
- **Content file: green on a fresh database, 26/28 passing + 2 tracked as `it.fails`**
  (drive run 18, at 37956d720, master 8141b650d merged in). The two tracked are pre-existing,
  outside W9: step 4 (#181) and step 18 (#185, after a restart with nobody in Duncan Hall the
  lobby has no way up — reproduced in isolation). Reaching green took a fresh database (boots
  fell from 40+ to ~8 min) and drive-script fixes (a busy act, waiting for the pack to be on,
  B's account, the shelf's Aevex in reach, the flush landing inside `say`). One product fix:
  **B22**, the phone's stale `packed` memo.
- **Scaffold file re-run on the same code: 9/9.**
- **Walk** (`e2e/tests/the-exchange-walk.spec.ts`): **green** (601de4e19). The walk's expectations
  were fixed, not the product: a narrow right column shows cards as chips, so it opens `which`
  by its chip; the price question is a command-bar prompt (Yes / No) named for the app.
- **Full suite** (`tools/suite`): **all 57 packages pass**, 29 min, green for source
  `d931b1375`. **`lint:family`: all 126 gates pass.**
- ✅ **W9 code-complete, 2026-11-30.**
- ⚠ **Pre-existing, outside W9:** step 4 — an emote by bare name does not reach a contact in
  another room (`wave Probo` is undirected; `wave ~contacts` reaches him). `dm` scopes
  `~here` + `~contacts`; emote targeting got no `~contacts` when the naming overhaul retired
  `online` (11-23). Filed as **#181** (owner, 11-30); the step is `it.fails` until it lands.
- ⭐ **For the owner (R3's consequence):** after step 15 steals A's phone, A has no carrier, so
  the payment credential is not presented and **15a cannot buy a phone with A's bank money**
  ("You can't cover…"); X4/X10/X12 cascade from it. That is R3 as planned — presenting needs a
  carrier — but it means a robbed player cannot spend their account at a shop until they reach
  a carrier. **Owner ruled (a), 11-30:** keep R3. A robbed player draws cash at a bank counter
  and pays in coin; 15a now does exactly that (B21).

**Full suite:** 17,075 passed, 1 failed. The failure was the field snapshot (`ridesField`
on `App`), fixed and committed; two master merges since mean the suite runs again.
