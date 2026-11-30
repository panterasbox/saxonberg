# The Exchange — implementation plan

Executes [the-exchange-requirements](../requirements/the-exchange-requirements.md) (agreed
2026-11-29). **Kind:** feature. **Lead end:** kernel. Every player gets a **line**: one object that
hosts their apps and holds their aether credentials, reached through any working carrier they bear,
filed in a register the Exchange keeps. Installing becomes a purchase. The five shipped apps, the
three credential kinds, the TPA and Goodkin's bank app are the consumers proved in this build.
Seeding design: [aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12; the reuse
ledger is § 12.10 and every row of it is accounted for under *New substrate*.

Paths below are relative to `packages/server/src/mud/` unless they start `packages/` or `docs/`.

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

- **B1 — carriers are derived, not tracked** (D2 said `_gainCarrier`/`_loseCarrier`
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
- **B6 — `closeLine` files a closed record** rather than deleting: the register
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
- **B11 — a wire body's line is a session line** (R4): `SandboxAvatar.lineKey()` is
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

## ⭐⭐ Host placement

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

## Reachability wiring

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
| cutting a line, delisting an app | `LineKeeper` (a `lineRefusal`), `AppStore` | § 12.9 |
| the works on the grid | `ExchangeWorks.isWorksUp` becomes a derived read | § 12.4 and the power-generation build |
| aether locks and the fob | `Lock.opensFor` passes itself as the reader to `lineShownTo` | lock-slate |
| retiring the duplicate keychain entry | `Lock.addToKeychain` | locks-requirements |
| the message-frame tooltip (*arrived through …*) | `LineReach.throughPhrase` | § 12.6 |
| an app degrading on a carrier that cannot show it | `LineCarrier.manifestsAs` | § 12.1 |
| `wallet grant` | `WalletApp` on the line | spending-grants-slate |

---

## Critical files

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

**Full suite:** 17,075 passed, 1 failed. The failure was the field snapshot (`ridesField`
on `App`), fixed and committed; two master merges since mean the suite runs again.
