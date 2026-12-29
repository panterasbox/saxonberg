# Credential

> ⭐ **Since the Exchange build (MR !742):** a person's aether credentials —
> the payment link, TPA clearance, the keychain, and a fourth kind, `license`
> — are the CHARACTER's: the person composes `CredentialWalletMixin` itself
> (under `HasLineMixin` on `Avatar`), persisted in the body's snapshot and
> forked to its shade or wire body by the `Line` slice — not on a
> `WalletApp` (which now holds nothing and only gives `pay`/`wallet`).
> **Issuers write the person directly (`ensureCredential`); presenting needs
> a carrier**, asked explicitly — `presentCredential(kind, reader)`, which the
> wallet answers with `getCredential` by default and a person answers only
> while a carrier shows their line to that reader. Locks, the payment scan and
> the TPA node ask it; a reader a restricted carrier shows the line to names
> itself (`Charge.reader`). The `TravelCard` is a
> carrier (`LineCarrierMixin`), not a holder. Bearer instruments — the NPC
> `PaymentCard`, the brass `Key` — are unchanged. See [exchange.md](./exchange.md).

The unified credential substrate: **one holder, many credentials-as-data.**
Where the engine once grew a new mixin (plus an aether-app and a
physical card) for every credential concept — `PaymentCredentialMixin`,
`TravelCredentialMixin` — a new credential **kind** is now a new *record*
held in one `CredentialWalletMixin`. The wallet is a dumb store; the records
carry the kind-specific authorization state; the verbs a credential lights up
live on the **holder**, not the record. Three credentials was the signal to
stop building mixins and build the holder.

Lives in `lib/credential/`.

## The two jobs a credential does

A credential conflates two separable jobs. Keeping them apart is what makes
"credentials as data" work:

- **Affordance** — holding the thing makes a verb *exist for you*. The old
  `PaymentCredentialMixin` carried `commandContributions` that pushed
  `pay`/`wallet` onto whoever held it. **Affordance rides the holder** (the
  wallet app / the card), via its static `commandContributions`.
- **Authorization** — whether a *specific* use clears (account linked, not
  frozen, within cap; destination registered). **Authorization rides the
  record**, read by the smart consumer that already exists (`BankingApi`,
  the TPA fork).

The travel credential only ever did authorization — its verbs (`tpa register`,
`teleport`) come from the terminal and the general verb set, not the
credential. The payment credential did both.

## Why a presentation, not a source of truth (§8)

The wallet is implant software, and the aether is **identity-blind** (EU
§8) — so the network can't vouch for what's in your wallet. Validity is
always the *issuer's* to confirm (a ledger lookup where reachable,
physical/social trust where not); carrying a credential is not the same
as it being true. That is why every record above is a *presentation*
and the issuer's own authorization state is the source of truth — the
engine's expression of the personhood-as-paperwork spine of *An Honest
Count*, not an incidental implementation choice.

## The records — `lib/credential/Credential.ts`

`CredentialKind` is a vocabulary (`payment` | `travel` | `key`);
`CREDENTIAL_KINDS` is its validation array. **Adding a kind is adding data.**

`Credential` is an abstract value-object base (NOT a `Stuff` — a plain object
the wallet owns, so its surface is ordinary methods, no proxy/persistence
reflection). It knows its `kind` and serializes itself to a plain
`SerializedCredential`. Two statics dispatch by kind: `Credential.mint(kind)`
(a fresh default record) and `Credential.fromData(row)` (rebuild from storage).

- **`PaymentCredential`** — the on-ledger record: linked-account set, active
  pointer, per-credential `spendCap`, `frozen` flag, and `authorize(amount)`
  (refuses over-cap or frozen — a security cap, never a fee). The behavior is
  lifted verbatim from the retired `PaymentCredentialMixin`.
- **`TravelCredential`** — the registered-node set plus
  `register`/`unregister`/`isRegistered`/`authorize`. Born with the
  **authored `fasttravel.bornWithNodes` floor** — read from settings, not a
  code constant (TPA reform D12/AC22; the panterasbox-lounge pack authors it —
  the lounge terminal alone, fast-travel-slate § Ticket agencies item 5 —
  and a kernel with no teleport pack has an empty floor and is correct); `fromData` unions saved entries on top of the floor, never
  clearing it. **Presentation-vs-clearance down-payment:** the record
  satisfies the `teleport`/`tpa register` *instrument* gate wherever it is held,
  but travel **clearance** is bound to the traveller's **identity** — read
  from and written to their aether-hosted wallet only, never a carried
  `TravelCard` (see [fasttravel.md](./fasttravel.md) § Identity-bound
  clearance). A card is a bearer *instrument/presentation*, never an
  authorization store — a narrow, non-ledger down-payment on the
  credential-wallet tail's "a credential is a presentation, not the source of
  truth" principle (the full issuer-authorization ledger stays deferred).
- **`KeyCredential`** — the **keychain**: a bag of **bearer** key entries
  (each a `{keyway, technology}` — an opaque lock-identity token + the lock
  technology it fits) plus a set of **master** technologies.
  `addKey`/`addMaster`/`removeKey`/`authorize(keyway, technology)` — it opens a
  lock iff it holds a matching entry, or a master for that technology (a
  brass key can't turn a keycard reader). The **same record** whether it lives
  in the wallet app's keychain (on the person) or on a physical `Key` Thing
  (`lib/lock/Key`, a card carrying one entry). **Bearer, not credentialed:**
  possession *is* access — a lock is revoked by **re-keying** (a fresh keyway,
  so the old entry silently stops matching), not a per-key ledger. The lock/key
  substrate lives in `lib/lock/` (`Lock` value-object + `LockType` +
  the `Lock` value class — the OO sweep's home for the key surface); its first consumer is the dorm door — see
  [residence.md](./residence.md). **Durability:** the physical `Key` persists
  with its holder (carried inventory rides the spine); the wallet app's keychain is
  session-durable in v1 (the physical key is the cross-restart form).

## The holder — `CredentialWalletMixin` (`lib/credential/CredentialWallet.ts`)

A keyed store of records (`Map<CredentialKind, Credential>`), base-agnostic so
it composes around both an incorporeal app and a corporeal card.
Surface (`CredentialWallet` interface): `getCredential(kind)` /
`ensureCredential(kind)` (mints if absent) / `hasCredential(kind)` /
`getCredentials()`. The typed `getCredential<K>` returns the concrete record
for the kind (`CredentialByKind` map).

- **Persistence** rides the `credentials` accessor (the old `registered`
  idiom): the getter yields the storable `SerializedCredential[]`; the setter
  rebuilds records (`Credential.fromData`, so travel re-floors). Persistent
  field: `credentials`. Session-durable in v1.
- **Born-with seeding** — a concrete holder declares
  `static defaultCredentialKinds`; the `_credentials` field initializer mints
  an empty record per kind, so `new PaymentCard()` carries its record without
  a seed (the clone pipeline replaces them on hydrate). The mixin itself
  seeds nothing.

## The three holders

- **`WalletApp`** (`lib/credential/WalletApp.ts`,
  `CredentialWalletMixin(AetherHostedMixin(Idea))`) — the **born-with wallet
  app**, the single app replacing the per-credential
  `PaymentImplantUpdate` + `TravelCredentialUpdate` twins. Injected once into
  an attunement host by `Avatar.installDefaultLoadout` (alongside comms +
  forums). `defaultCredentialKinds = ['payment', 'travel']`. Affords the
  payment verbs to its host via the `self` bucket; travel adds no holder-verbs.
- **`PaymentCard`** (`lib/banking/PaymentCard.ts`, `CredentialWalletMixin(Good)`)
  — the carryable, losable, freezable card, on one account. ⭐⭐ **It is made out to one person**
  (food-and-drink R28): it pays when whoever presents it owns the account it is linked to, or buys for
  the house that does (`cardDeclines` in `BankingLogic`, read off the account; nothing is kept on the
  card). A finder, a thief or a friend is refused (*That card doesn't draw on an account you can spend
  from.*). Listed in an NPC's `props:` it is made out to that NPC, on their own account, once, as their
  belongings are first stood up (`Patron.takeUpCards`). Somebody carrying several pays with their own.
  `defaultCredentialKinds = ['payment']`; affords `pay`/`wallet` via the
  `inventory` bucket. Cloned per issue by `BankingApi.issueCard`.
- **`TravelCard`** (`domain/common/tpa/TravelCard.ts`, `CredentialWalletMixin(Good)`)
  — a carryable TPA card: a bearer **instrument**, never a clearance store (its
  floored `travel` record satisfies the instrument gate; authorization is
  identity-bound). `defaultCredentialKinds = ['travel']`; affords no
  holder-verbs (the terminal affords `tpa register`; the ticket clerk hands one out
  free via `procure card`).

The cards stay **thin per-kind subclasses** — they share storage, resolution,
and the holder mixin, and differ only in their static `commandContributions`.
This is deliberate: per-instance affordance (verbs varying by which record a
holder carries) exists today only for the `environment`/`peers` buckets
(`InstanceContributor`), not the `self`/`inventory` verbs a held thing gives
*you* — those are static-by-class. Keeping affordance kind-specific via two
trivial subclasses avoids touching the command hot path.

## Resolution — one scan, either base

Consumers no longer scan for a typed credential; the scan is an **MQL
`person` pool** (bearer semantics — the on-person seed: self + hosted
apps + slot occupants + carried; a card on the floor is never
"presented") filtered on `isCredentialWallet` + record-presence /
`!frozen` — they find the **holder** and read the record:

```ts
MqlApi.resolveMany('person', { commandGiver: actor, scope: 'person' })
  .stuff.find((s): s is Stuff & CredentialWallet =>
    MixinApi.isCredentialWallet(s) && !!s.getCredential('travel')) ?? null
```

`MixinApi.isCredentialWallet` (registry constant `Mixins.CredentialWallet`) +
a record-presence filter reproduces the old per-kind `isPaymentCredential` /
`isTravelCredential` scans exactly — including the **frozen-skip** (the
payment predicate filters `!record.isFrozen()`, so a reissued card is found
in place of a revoked one) and the **either-base** reach (a carried card via
the seed's inventory leg, the hosted wallet via its host-descent leg of the
three-base model — see [augmentation.md](./augmentation.md)); the seed's
on-person-first emission keeps the implant-first preference.

## Consumers

- **Banking** (`BankingLogic`) — `reachableCredential` resolves the holder,
  returns its `payment` record; `settle` / `openAccount` (auto-link) /
  `activeCredential` (context-derive the actor's routing credential) / `issueCard`
  read/mint it. `issueCard` returns the card holder (`Stuff & CredentialWallet`).
  Mutating a resolved credential (`setActiveAccount` / `setFrozen`) is the
  `PaymentCredential` value-object's own behavior — the wallet verb holds the
  record and calls it directly (no gate to route through `BankingApi`). See
  [banking.md](./banking.md).
- **Fast travel** — the node's `quoteRide` (which the ride and the board,
  `FastTravel.renderDepartures`, both ask) and `tpa register`
  (`FastTravel.registerFor`) present the `travel` record with
  `presentCredential('travel', node)`. See
  [fasttravel.md](./fasttravel.md).

## Persistence

Session-durable in v1: the wallet update is re-cloned each login from its
`defaultCredentialKinds`, so a payment credential's links re-establish via
`openAccount` on relog and the travel set resets to its born-with floor. No
new collection — the records live in the holder's `data.credentials`.
Cross-restart durability rides future persistence work (aug-state
colocation; inventory persist-back).

## ⭐ A cast key turns the lock (ceramics W7, M9)

A physical `Key`'s keyway is part of its SHAPE, so an impression carries it:
`impress key in wax` records every non-`keycard` entry of the key's
`KeyCredential` in the impression's `carried.keys`, and a cast from that
impression — the key's own row, in brass — gets `addKey` for each. The cast
key is a bearer key like any other: possession is access, and the lock's
`opensFor` scan finds it in the carrier's hands. A keycard's function is a
chip, not a shape: its impression carries nothing. Re-keying a lock is still
the revocation (the copied wards stop matching). The cast records whose key
it was taken from (`Tangible.castFrom`) and judges nothing. See
[mould.md](./mould.md) § Impressions.

## Deferred

The credential-wallet slate that designed this substrate is retired
(fully absorbed here, 2026-09-20) — this build shipped the holder +
migrated payment and travel; these remain the design space:

- **Deputization** as a native tenant (the slate's first intended tenant,
  descoped from this build) — wired to `AccessApi` via an MQL group over a
  derive-on-read authorization ledger. Its driver is the EU murder arc's
  proctors-office pathway (`eternal-university-narrative-slate.md` §14,
  the registrar/morgue access immsim).
- **The issuer-authorization ledger** — the slate's "credential is a
  *presentation*, not the source of truth": validity derived from the
  issuer's append-only `authorize`/`revoke` ledger, the record being the
  boarding pass, not the clearance. v1 records ARE the source of truth.
  Still open: whether it lands as one shared `authorization_events`-style
  ledger keyed by `{issuer, kind}` or a per-issuer ledger (the slate's
  lean was per-issuer — each authority owns its own grants; deputization's
  would live with the proctors).
- **A single `CredentialCard`** — the slate's "one card, polymorphic on its
  record." v1 keeps two thin per-kind subclasses (the affordance constraint
  above); collapsing to one class waits on per-instance `self`/`inventory`
  affordance.
- **A thin credential Api** (the slate's open dial 2) — not built (and the OO sweep retired `CredentialApi` itself: `lock.opensFor(mover)` + `Lock.issueKey`/`issueMasterKey` live on the `Lock` value class); the
  holder's plain methods are consumed directly by banking / fast travel.

## Module layout

```
lib/credential/
├── Credential.ts            CredentialKind vocab + Credential base
│                            + PaymentCredential / TravelCredential records
├── CredentialWallet.ts      CredentialWalletMixin (the holder) + interface
├── WalletApp.ts  the born-with hosted wallet app
└── __tests__/Credential.test.ts, CredentialWallet.test.ts

lib/banking/PaymentCard.ts          CredentialWalletMixin(Good), payment
domain/common/tpa/TravelCard.ts     CredentialWalletMixin(Good), travel
```

Registry: `Mixins.CredentialWallet` (`lib/mixin.ts`),
`MixinApi.isCredentialWallet` (`api/mixin.ts`),
`TemplatePaths.walletApp` (`lib/paths.ts`).

## Cross-references

- [banking.md](./banking.md) — the `payment` credential consumer (settlement,
  the risk ladder, the `wallet` verb).
- [fasttravel.md](./fasttravel.md) — the `travel` credential consumer (the
  TPA fork, `tpa register`, the scan-to-register unlock + born-with floor).
  ⚠ Since the TPA reform the credential gates the *network*, never
  teleportation itself: the kernel `teleport` verb's free-movement and
  anchored-spell forks read no credential at all.
- [augmentation.md](./augmentation.md) — the three-base capability model and
  the aether hosting relation the wallet update rides.
