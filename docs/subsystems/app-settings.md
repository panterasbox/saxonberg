# App settings

Application-wide, operator-managed configuration: the values that are
*game-managed* (an operator changes them in-app and they persist) but are
*not* per-player, per-Stuff, secrets, or deploy-time infra. The fourth
config category, alongside per-player `settings`
([shell-environment.md](./shell-environment.md)), per-Stuff `Propertied`
([properties.md](./properties.md)), and server-persisted client-UI-state.

Source of truth for this subsystem.

## Shape

Three small pieces, modeled on the `WorldClockState` (Document) ↔
`WorldClockApi` (operations surface) split:

| Piece | File | Role |
|---|---|---|
| `AppSettings` | `lib/config/AppSettings.ts` | Singleton `Document` (`app_settings` collection) + the `AppSettingKeys` key vocabulary. Pure persistence + the warmed cache. |
| the platform pack's settings | `packages/content/platform/documents/settings/<area>/<section>.settings.yaml` | The single source of the settings' **values** — split by key prefix (`combat.settings.yaml`, `banking.settings.yaml`, …; un-dotted keys in `core.settings.yaml`). |
| the `settings` content kind | `PackLogic` (`settingsStrategy`) | Merges the pack's defaults into `app_settings` at boot — **merge-missing** ([content-packs.md](./content-packs.md)). |
| `AppApi` | `api/app.ts` | The runtime read/write surface (and the future home for app-level ops). |
| `config` verb | `cmd/system/config.yaml` + `config-show.yaml` + `config-set.yaml` (three shapes by arity) + `platform/idea/cmd/system/Config{List,Show,Set}Controller.ts` | Developer-gated in-app editing. |

### Storage is an open key/value bag, not a field per setting

`AppSettings` persists a *single* field — `values: Record<string,string>`,
so `persistentFields = ['values']` and never grows. Adding a setting is a
YAML entry plus a consumer; it never changes the Document's persisted
shape. The bag round-trips natively through Mongo (no marshaller). The verb
can set *any* key (open namespace).

### Values in YAML, keys in code — no code-side defaults

The settings' **values** live only in the DB, installed from the platform
pack's settings files. There is no code defaults map: a code constant
duplicating the shipped values would just be a second copy on disk of
what the installer already guarantees.

What stays in code is the **key vocabulary** — `AppSettingKeys` (in
`AppSettings.ts`) — so consumers reference a constant, not a bare string (a
typo is a compile error):

```ts
// lib/config/AppSettings.ts
export const AppSettingKeys = {
  defaultStartLocation: "defaultStartLocation",
  evacuationFallback: "evacuationFallback",
} as const;
```

```yaml
# packages/content/platform/documents/settings/platform/core.settings.yaml — the single source of the values
settings:
  - key: defaultStartLocation
    value: /world/lounge/idea/warren
  - key: evacuationFallback
    value: /world/void
```

## The `AppApi` surface — runtime operations only

```ts
AppApi.setting(key): string              // sync cached read; values[key] ?? ""
AppApi.settings(): Record<string,string> // the whole bag, for the listing
AppApi.setSetting(key, value, seat?): Promise<SettingWrite> // law check, seat check, write + persist + refresh cache
AppApi.lawFor(key): Promise<string|null> // the provision that sets the key
AppApi.projectLaw(): Promise<LawProjection> // the law's values into the row (installer, floor)
AppApi.settingAt(key, placePath): Promise<string>   // a legal parameter read at a place (paths W9)
AppApi.setAt(key, placePath, value, seat?): Promise<LocalSettingWrite> // a place's own value
AppApi.localLawAt(placePath): Promise<LocalLaw[]>   // what differs from the realm's, for `government`
```

- **Reads are synchronous** off the warmed cache — the evacuation path in
  `Container.cleanupOnDestruct` cannot `await`. The seeder guarantees the
  value is present, so reads just hit the cache — no code-side fallback; an
  unseeded/unknown key reads `""`.
- **Reads are ungated**: the internal consumers (evac, avatar-mint) are
  engine code, not developers. **`setSetting` is reached only through a
  seat's verb** — `config` (the Prime Minister's) for a Tier B key,
  `treasury set` / `reserve set` for a Tier C one (§ The tiers); the gate
  lives at the verb, not duplicated on the Api.
- **`setSetting` is self-refreshing**: the cache holds the very instance it
  mutates and saves, so there is no separate re-read.
- **No boot/seed/warm method.** `AppApi` is the home for app-level
  *operations* (settings now; `shutdown()`, MOTD, maintenance mode later —
  things an operator invokes). Installing the defaults (the platform
  pack's `settings` kind) and the boot
  cache-warm (`AppSettings.warm`) are bootstrap infrastructure (below), not
  Api methods — deliberately unlike `WorldClockApi.boot()`, because the
  clock's boot starts a running subsystem whereas app settings have nothing
  to start.

> **Not the backend `Application`.** `AppApi` (`mud/api/app.ts`) is the
> in-engine domain surface. The backend `Application` class
> (`packages/server/src/backend/Application.ts`) is server / OAuth / signup
> orchestration a layer down. Adjacent names, different layers.

## Installing + warming is a bootstrap concern

**Install.** The `platform` content pack ships the values as the
**`settings` content kind** (content-packs wave 2 — the former
`AppSettingsSeeder` + `mud/config/app-settings.yaml` are gone):
`documents/settings/<area>/<section>.settings.yaml`, each `{ settings: [{key, value}] }`,
split by key prefix so a subsystem's dials sit together. `PackApi.install`
reconciles them **merge-missing**: a fresh DB gets every key; on later
boots a key *new* to a file is merged into the existing row (reported
`merged`), while a key an operator changed via `config` is **kept — never
a conflict** (`pack diff platform /settings/<section>` shows the pack's
default against the operator's value). A settings key is unique across
the install set (two files claiming one key fail the claimant pack at
`flat-key`); a vanished file keeps every value.

**Warm.** The cache is held on the `AppSettings` Document (a `private
static` singleton slot). `AppBootstrap.run` `await`s `AppSettings.warm()`
once at startup — after the install has populated the row and before any
consumer reads a setting (the evac path can't `await`); a live `pack
sync` that merged a key re-warms it. `warm` only loads the row into the
cache (or an empty instance if nothing's been installed/set); it does
**not** install. Reading a setting before the warm step throws loudly
(`AppSettings.getCached`) rather than returning a silent `undefined`.

## The `config` verb

Single-token `config`, in the `system` command category, gated by the
`/lib/command/validators/requiresPrimeMinister` validator — the world's
Tier B dials are the chief executive's (wizard-axis cleanup D12, 2026-11-05:
setting a dial is not authoring TypeScript, so the wizard validator it
used to carry was the wrong axis). A Tier C key is refused inside with
`tier-c`, naming its seat and verb:

```
config                                       list every setting + current value
config defaultStartLocation                  show one
config defaultStartLocation /world/lounge   set one (persist + refresh cache)
```

Two optional positional args (`key`, `value`); not subcommands. `value` is
a single token (a setting value is a path/scalar) — not greedy, because a
greedy arg is treated as required and a required arg cannot follow the
optional `key`. The listing shows every setting and its current value,
flagging keys outside the `AppSettingKeys` vocabulary with `*`. Setting a
key not in that vocabulary succeeds and round-trips (open namespace) and
earns a soft prose note — prose only, status stays `ok` (the write
succeeded; it is **not** a `controller-rejected` envelope note).

## The two v1 settings and their consumers

| Key | Seeded value | Read by |
|---|---|---|
| `defaultStartLocation` | `/world/lounge/idea/warren` | The avatar-mint sites stamp it into a new avatar's `startLocation` at clone time: `EmbodyController.commit` (char-gen) and `Login.enterAsGuest` (a throwaway guest), plus `TestHooks` for the wire harness. ⚠ Named `Application.createDefaultAvatarTemplate` as a third site until 2026-10-01; that method does not exist anywhere in the code — it was deleted with the fork-a-row-per-player scheme. (`Login.mintRandomGuestAvatar` is real: the private static behind `enterAsGuest`.) |
| `evacuationFallback` | `/world/void` | `Container.cleanupOnDestruct` — where an orphaned `HasInteractive` evacuates when its container destructs with no outer. |

`defaultStartLocation` supplies only the *initial* value of each avatar's
per-character `Avatar.startLocation` field (the durable spawn/recall home,
individually mutable thereafter). The Avatar seed YAML no longer carries a
`startLocation` literal — all three mint sites inject from app config, so
an operator can move the new-player spawn in-app without a deploy.

`evacuationFallback` defaults to the void deliberately: `Void` is
the bootstrap-pinned, destruct-refusing singleton built to be the evac
fallback — a more reliable live Container than any ordinary room. This
replaced the retired `config/constants.ts` constant, which conflated the
spawn default with the evac fallback and pointed evac at the (destructible)
lobby.

> Later builds added their own keys (reactions, forums anti-snowball,
> renown/participation/producer/influence/conviction, the `crafting.*`
> family — broken threshold + delivery floor, wear-per-use rates, the
> keenness dials, repair pricing, the salvage rate); each is documented in
> its own subsystem doc. The table above is the original v1 exemplar pair,
> not a live registry — `AppSettingKeys` is.

## The scattered-constant sweep

A pass over modules predating this subsystem lifted a handful of hardcoded
policy literals into the bag. The bar is deliberate: a candidate is a
**single-source** value an operator would plausibly tune live — *not* a
per-Stuff/template field default, per-species content, a physics constant, a
safety/recursion guard, a deliberate mechanism cadence, or a value already
gated elsewhere (e.g. `dm`'s recipient cap is enforced by the `dm.yaml`
cardinality, so its controller backstop stays a literal; the introduce
regard bump is a flagged-replaceable demo, so it stays put).

| Key | Seeded value | Read by |
|---|---|---|
| `chat.historyCap` | `200` | `ChannelCatalogue.recordHistory` — per-channel in-memory history ring cap. |
| `chargen.nameMinLength` / `chargen.nameMaxLength` | `2` / `24` | `EmbodyController.validateNameToken` — inclusive name-length bounds. |
| `status.maxLength` | `100` | `StatusMixin` `sanitizeStatus` — max rendered status one-liner length. |
| `stream.featuredProgram` | `""` (`documents/settings/platform/stream.settings.yaml`) | `StreamLogic.frontListing` — the program the anonymous `GET /api/front` answers with when a link names none; empty → no show band ([livestream.md](./livestream.md)). Tier `B`: `config stream.featuredProgram <name>`. |
| `front.discordUrl` / `front.publicRecordUrl` | `""` (`documents/settings/social/front.settings.yaml`) | `FrontRoutes` — the front page's footer links *Discord* and *the public record* (`front.privacyUrl` retired: *Privacy* is the page's own, front-page D27), each sent only when the value parses as an `https:` URL (sent as the parsed `href`; a set value that does not parse is logged and absent). Nothing is set by default. Tier `B`: `config front.discordUrl https://…` ([client-shell.md](./client-shell.md) § The front door). |
| `press.frontPage` | `/compact/executive/organization/prime-minister` (`documents/settings/social/press.settings.yaml`) | the anonymous press room, archive and calendar — the one publisher the front page stocks ([press.md](./press.md)). ⚠ Seeds merge-missing: a world seeded before front-page-sources keeps its old list until `config press.frontPage /compact/executive/organization/prime-minister`. |
| `court.juryTenure` | unset (not seeded) | `CompactLogic.inJuryPool` — the Court Act's jury tenure in days (Schedule S.1): a member sits on a jury when their account is at least this old; **unset means as old as the oldest account**. A whole number ≥ 0, else `config-bad-value`; set, it has no way back to unset (archive D14, D31). `config court.juryTenure <days>` says what it now means (the row `config-set-court.juryTenure`). Tier `B` until the legislature sits ([court.md](./court.md)). |
| `archive.copyHour` | `4` (`documents/settings/platform/archive.settings.yaml`) | the archive's nightly copy — the hour, 0–23 on the server's local clock, independent of the wipe's `world.reset.*` dials; a value outside 0–23 or not a whole number is `config-bad-value` (archive D30). Tier `B`. |

Each consumer reads through a local try/catch helper that falls back to the
historical literal when the cache is unread (pre-warm / tests), so the
migration is behavior-preserving and safe on the hydrate-at-boot path.

## Adding a setting

1. Add a `key`/`value` entry to the platform pack's
   `documents/settings/<area>/<prefix>.settings.yaml` (the file named by the key's prefix;
   a new prefix is a new file).
2. Add the key constant to `AppSettingKeys` (`lib/config/AppSettings.ts`).
3. Read it where it's consumed: `AppApi.setting(AppSettingKeys.yourKey)`.

That's it — no change to `AppSettings`' persisted shape, no new Api. The
installer merges the new key into the row on the next boot (existing
values untouched). A setting nobody reads is inert, so the consumer is
the real work.

## Boundaries — what is *not* app settings

- **Per-player** preferences → `EnvironmentMixin` `settings`
  ([shell-environment.md](./shell-environment.md)).
- **Per-Stuff** state → `Propertied` ([properties.md](./properties.md)).
- **Client-UI-state** persisted server-side → its own (TBD) substrate.
- **Secrets / deployment / infra** (Mongo URI, OAuth, ports) → `.env` /
  SSM Parameter Store ([deployment.md](../deployment.md)).
- **Module-internal code constants** → colocated in their owning module.

## The Schedule of Parameters (economic bootstrap, 2026-09)

The economic bootstrap reads its numbers from the settings singleton and
calls that set **the Schedule**: `reserve.*` (`moneyPerActiveMember`,
`windowRatePerYear`, `haircut`, `ladder.termsRequired`,
`ladder.loansRequired`, `ladder.workingCapitalCap`,
`repaymentShareMin/Max`, `defaultHorizonGameDays`, `indexBasket` — the
four Market Street counters since alpha-places) in
`settings/economy/reserve.yaml` — the Governor's, through `reserve set`, which
refuses any other row; `treasury.*` (`arrivalPrincipal`,
`noteDischargeGameDays`; the opening advance is per business, `Business.openingAdvance` on its own row — money-sweep W10) and the estate clocks
(`estate.dormantAfterDays`, `estate.escheatAfterDays`,
`employment.absenceVacatesAfterDays`) in `settings/economy/treasury.yaml`;
`retail.stockingElasticity`, `retail.termsMargin` in `settings/economy/retail.yaml`;
`press.indexEditionGameHours` in `settings/social/press.yaml`. Every read carries
a code floor equal to the shipped value; an unseeded row reads as absent
(`Number("")` is 0, which is a value, not an absence — the dial helpers
check the text first). See [credit.md](./credit.md).

## The tiers — every key carries one

Every key in `AppSettingKeys` is tagged in **`AppSettingTiers`** (beside
the vocabulary, `lib/config/AppSettings.ts`) with its entrenchment tier
([measurement.md § Layer 3](../measurement.md)): `B` — set by whoever
ships the code, through the Prime Minister's `config` — or `C:<office>`,
a political dial the polity sets through that seat's own verb
(`SettingTierVerbs`). ⭐ **Totality is the compiler's**: the record is a
`Record<keyof typeof AppSettingKeys, SettingTier>`, so a key added to the
vocabulary without a tier is a type error and the build fails — a dial is
classified deliberately, never by silence. `AppApi.tierOf(key)`,
`AppApi.seatFor(key)` and `AppApi.whoSets(key)` read it (an unregistered
key, the open namespace, is `B`).

| tier | keys | set by |
|---|---|---|
| `C:minister-of-finance` | `banking.salesTaxRate`, `banking.localTaxShare`, `banking.corpoRoyaltyRate`, `retail.consignment.commissionRate`, `treasury.arrivalPrincipal`, `treasury.openingAdvance` | `treasury set <row> <value>` |
| `C:central-bank-governor` | `banking.withdrawalDailyCap`, `banking.withdrawalDailyCapCircle` (capital controls) | `reserve set <row> <value>` (which also writes the Schedule's `reserve.*` rows) |
| `B` | everything else | `config <key> <value>` |

Fiscal is the Minister of Finance's, monetary the Governor's; each verb
refuses the other's keys with `wrong-seat`, naming who sets them — the
independence clause in code. A Tier C set lands in the officer's
**chronicle** as a deed (*"As Minister of Finance, set
`banking.salesTaxRate` to 0.1; it was 0.08."*), the governance record
(`BankingControllerBase.setSeatDial`). The `reserve.*` Schedule rows stay
`B`, written by the Governor's `reserve set`, though they are arguably the
reserve's mandate (Tier C) — an open the owner may decide.

`game.name` (`AppSettingKeys.gameName`, Tier B) is the deployment's game
name — Saxonberg is the platform; this deployment's game is *Pantera's
Box*. The deployment's world pack ships it (`panterasbox-lounge`'s
`settings/lounge.yaml`), and the fiction reads it where it names the game:
the lounge says *"The <game.name> Lounge"* (`Lounge.getShortDescription`);
unset, the row's own *"The Lounge"* stands.

## The law sets some keys (standing build, 2026-12)

⭐ **The law is the record of truth; the settings row is its projection.**
A `parameter:` provision of a Compact law in force names a key and a value
(`LawCatalogue`, over the `law` documents at `/compact/law`), and
`AppApi.projectLaw()` writes every such value into the row. Its callers are
the writers of that root — the pack installer (after `install` and `sync`)
and the floor (after an enactment) — so a law change is a content change and
its numbers go live with it. What counts as *setting* a key: an instrument in
force (not `model`, `repealed`, `superseded`, `suspended`), a provision with
no `repealed:` and no `uncodified` state, and a non-null value. A value
written with its unit projects its magnitude (`247 K` → `247`); lists and
maps project as JSON. With no law installed (a platform-only world) nothing
is projected and the YAML values stand.

`AppApi.setSetting(key, value, seat)` asks the law **first**:

| the key | answer |
|---|---|
| set by a law, no `setBy` | refused **`set-by-law`** — *"labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the law to change it."* `config`, `treasury set` and `reserve set` all answer it |
| set by a law that delegates the dial (`setBy`, optionally `range`) | the tier rule below decides who may set it; then a value outside the law's `range` is refused **`law-range`** (*"<key> must be between <low> and <high> — the Money Act, S.n."*). A projection writes a delegated key only where the row lacks it — the seat's order stands |
| no law | the tier rule alone, as before |

`AppApi.lawFor(key)` (async — the index loads on use) answers the citing
provision (`standing-act/S.1`) or `null` (`whoSets` still answers by tier
alone). The test world's write skips both checks: `AppApi.stageSetting`,
gated to the test harness, behind `testharness setting <key> <value>` — and
a later projection writes the law's value back.

### House rules are read too — the `norm:` clause (sanitation review R1, 2026-12-23)

`LawCatalogue.parse` reads a sixth typed block beside `parameter`, `award`,
`trope`, `counting` and `weight`: `norm: { <subject>: <value>, …, at?:
<path> }` → `NormClause` (`lib/governance/Law.ts`). It is the
first clause code reads outside the Compact's root: a **house rule**
(house-rules-act — a `law` document at `<extent>/law/`, `enactment.process:
proprietary`, binding everyone within the holder's extent, never a crime).
Refused by citation: a `norm:` on a provision whose `enforcement` is not
`norm` (*an expectation with no enforcement*), on an instrument that is not
proprietary, an `at` past the document's own extent (1.2: *no house rule
reaches past the holder's extent*). What a subject is and what may be written
under it is declared by whoever judges it (a `NormSubject` — [sanitation.md](./sanitation.md)
§ *The commons* says how to add one); one nobody declares, or a value its
judge cannot read, is said in `errors` and the rest of the document stands.
The source is read for them once, and again only when it changes (a reload, a
pack installed), so a law written over and over reads nothing twice.
`LawCatalogue.normAt(subject, paths)` walks the covering parcel and its parents,
longest `at` first, nearer parcel before farther; a tie raises one
diagnostic and the first in path order stands. ⭐ A norm sets no key, pays
nothing and schedules nothing (P29), and the Compact's index never holds it;
a write to any `law` document is told to the catalogue at `DocumentLogic`'s
funnel (`forget(paths)` — the Compact's index is re-read only for a path
under `/compact/law/`). Readers: `Commons` (see
[sanitation.md](./sanitation.md)).

## A legal parameter read at a place (paths W9, 2026-12)

⭐ **The nearest value on the way up wins; the root is the row above.** A law
clause may let a place hold its own value of a key: `parameter: { …, local:
tighten-only | range | free }` (with parallel keys, one bound per key, `null`
where the key is the realm's alone — `LawParameter.getLocal()`). The value is
a `local-law` document at `<place>/<key>`, kept by the settings logic alone
(`filed: kept`, shipped as `<key>.local-law.yaml`). The place is a
**locality** — the tree that decides whose law covers ground — so a sale is
read at the locality covering its venue (`AddressApi.resolveLocalityFor`).

- `AppApi.settingAt(key, placePath)` — a key whose clause declares no `local`
  reads exactly as `setting(key)`, and a stray document under it is never
  read; otherwise the nearest `local-law` at or above the place, else the row.
  The sales tax and its local share are read this way (`BankingLogic`).
- `AppApi.setAt(key, placePath, value, seat)` — `treasury set <row> <value>
  --at <place>`; every check is the write's: the key is local
  (`local-law-not-local`), the verb is the seat's (`local-set-by` — so `config
  … --at` is refused naming who sets it), the place is a locality
  (`local-law-no-place`), no government of its own covers it — *the Compact's
  ground* (`local-law-own-enactment`), the actor holds the seat or carries it
  while vacant (`local-law-not-seated`), and the value is inside the bound
  (`local-law-range`: the clause's own `range`; `local-law-tighten`: no higher
  than the value in force above the place; `free`: anything). The value goes on
  the officer's record.
- `government` prints *Local law here: sales tax 5% (Market Street) — the
  realm's is 8%.* for each parameter set at or above where you stand that
  differs from the realm's (`AppApi.localLawAt`), none where the realm's
  applies. A parameter's name is its provision's own words (the text before
  its `{key}`); a key ending `Rate`, `Share` or `Fraction` reads as a percent.

Shipped: the Treasury and Credit Act's sales tax (S.1, `local: range`,
`range: [0, 0.15]`), and Market Street's 5% (the eternal-city pack).

## Deferred

A richer typed schema (per-setting value types, validation, migration — à
la `SettingsSchemaEntry`); more app-wide knobs (MOTD, world feature flags,
the lounge distribution dials); and the further `AppApi` operations
(`shutdown()` etc.). All land with their own builds; v1 is the two
start-location knobs and the read/write/verb surface.

## History

The build first shipped (`6897f4dd`) with the values in a code constants
map (`lib/config/keys.ts`'s `AppSettingDefaults`) that `AppSettings.loadOrSeed`
copied into the DB, with `AppApi.setting` falling back to the map. MR
review (`b8785c38`) replaced that with the current model: the values live
only in the DB, seeded from `mud/config/app-settings.yaml` by a backend
`AppSettingsSeeder` (a code defaults map was a redundant second on-disk copy
of what the seeder already guarantees). `keys.ts` was deleted (the key
vocabulary folded into `AppSettings.ts`), `loadOrSeed` became the cache-only
`warm`, and the `setting` fallback was dropped. Content-packs wave 2
(2026-08-25) retired the seeder: the values became the `platform` pack's
`settings` content kind, split by key prefix, merge-missing through the
installer.

The standing build (`86db7d5e61..5aa4de33a3`, build/standing, MR !890) made
the law live: `LawCatalogue`, `AppApi.projectLaw`/`lawFor`, the `set-by-law`
and `law-range` refusals ahead of the tier rule, `AppApi.stageSetting` behind
`testharness setting`, and the `game.name` key.
