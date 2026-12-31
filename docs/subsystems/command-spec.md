# Command Spec — Author Guide

> **Verbs are for physical acts; operations are apps.** A verb earns a
> word when a body does something to matter — `muddle`, `pour`, `wash`.
> Counting stock, setting par, the P&L, which account pays are *apps*,
> and apps have homes: `house`, `wallet`, `job`. So no `stocktake` (`house
> stock`), no `par` verb (`house par`), no `buy --for` (a purchasing
> position puts the house account in your wallet — `wallet use house`),
> no `bus` (`get`/`put`). And **no verb exists that only an NPC can
> use**: the head bartender's restock is the same three things a player does (graduated
> from the libations slate, 2026-09).

> **A word occupies the global verb namespace only if it is the PRIMARY
> NAME OF A DISTINCT ACT.** Synonyms belong to the catalogue; preferences
> belong to per-character aliases (graduated from the content-packs
> slate, 2026-09).

How to add a verb. This is the prescriptive companion to
[command-routing.md](./command-routing.md) (the pipeline) and
[command-parsing.md](./command-parsing.md) (the tokenizer). Read those
when you need to know *what happens*; read this when you need to know
*how to write a new one*.

A command lives in five places:

| Artifact | Where | Sets |
|---|---|---|
| **YAML view** | `content/platform/cmd/<category>/<verb>.yaml` in the **`platform` content pack** (`packages/content/platform/`) | verbs, args, options, scope, validators |
| **Controller** | `mud/platform/idea/cmd/<category>/<Name>Controller.ts` | execution body |
| **Controller template** | `content/platform/idea/cmd/<category>/<Name>Controller.yaml` in the platform pack | template doc for `StuffApi.clone` |
| **Discovery** | `static commandContributions` on a class or mixin | which givers see this verb on their recency stack |
| **Validators (optional)** | `mud/lib/command/validators/<name>.ts` | per-field validators referenced by path |

Commands are grouped into **category subdirs** mirroring the subsystem
taxonomy. The ten categories: `perception`, `social`, `movement`,
`posture`, `inventory`, `boundary`, `shell`, `author`, `system`,
`charactergen`. (Later builds added more — see CLAUDE.md's category
roster; the magic build added `magic` for `cast`/`spells`, the casting
core's verb surface, and the work-contracts build added `work` for the
labor market — the board-afforded `job` + the travelling `job fulfill`, see
[contract.md](./contract.md).) The category prefix is **load-bearing and uniform** — it
appears in the YAML `controller:` field (`perception/LookController`),
the seed `class:` path (`/platform/idea/cmd/perception/LookController`), and
every `commandContributions` entry (`'perception/look.yaml'`). The
preloader walks the command tree recursively, so a verb collides only within its
own namespace (a future `play piano` and char-gen's `play` coexist). If
a new verb doesn't fit an existing category, propose a new one rather
than dropping it at the `cmd/` root.

The schema for the YAML lives at `mud/lib/command/command.schema.json`
(the kernel — the validator's home) and is enforced at boot.

### Views are content — the `command-view` document kind

Since content-packs wave 2 the engine verbs' views are **content**: the
former `mud/cmd/` tree is the platform pack's `content/platform/cmd/` (195 views,
24 categories), installed as `documents` rows of `kind: 'command-view'`
at the view key's document path (`perception/look.yaml` →
`/platform/cmd/perception/look`; a content tree's own views by ONE rule — a
locality's `world/<…>/cmd/<verb>.yaml` → `/world/<…>/cmd/<verb>`, an
industry's `trade/<industry>/cmd/<verb>.yaml` → `/trade/<industry>/cmd/<verb>`
(reserved; none ship yet): a key whose first segment is not `cmd` and
that carries a `cmd` segment is a content-tree key at `/<key>`). `CommandApi.preloadAll` serves the **store
first**, then the on-disk command trees for whatever the store did not
and **nothing else**: once a store has been served, a view the store
lacks is a miss, not a file (content-packs wave 3 deleted the disk
fallback and `CommandApi.diskFallbacks`; the seven domain-local views
under the eternal localities now ship in the `world-seed` pack). The
cache key stays the view key — the
`commandContributions` string — so nothing that references a verb
changed. A CMS edit of a view's help goes live through
`CommandApi.reload(path)` without a restart; an edit that changes its
`controller:` or its validator set is **wizard code trust**
([document-store.md](./document-store.md)). **Offline** — no store was
ever preloaded (a unit test, a stripped boot) — a view is read from the
packs' own files (`PackApi.contentRoots()`, cached until `clearCache`),
so a bare `CommandApi.getCommand` still works; a checkout with no
resolvable packs reads nothing.

## Domain-local commands — verbs that live with their content

Most verbs are **general engine/capability verbs** and live in the
platform pack's `content/platform/cmd/<category>/` tree above. But a verb can be **bespoke to one
locality's object** — a real command with no reuse anywhere else, whose
only home is a single piece of authored content. Filing such a verb in a
global engine category is dishonest: it isn't a capability the engine
offers, it's a fixture of one place. For these, the spec **and**
controller live *with* the content, in a locality bundle:

Specs and controllers stay **separate** (the same split as the global
tree): the spec goes in a `cmd/` segment, the controller in a sibling
`command/` segment.

| Artifact | Global engine verb | Domain-local verb |
|---|---|---|
| **YAML view** | the platform pack's `content/platform/cmd/<category>/<verb>.yaml` | the locality's pack: `content/world/<sphere>/<locality>/cmd/<verb>.yaml` (`world-seed` for the eternal localities today) |
| **Controller** | `mud/platform/idea/cmd/<category>/<Name>Controller.ts` | `mud/world/<sphere>/<locality>/idea/cmd/<Name>Controller.ts` |
| **Controller template** | the platform pack's `content/platform/idea/cmd/<category>/<Name>Controller.yaml` | the locality's pack: `content/world/<sphere>/<locality>/idea/cmd/<Name>Controller.yaml` |
| **`controller:` field** | absolute `/platform/idea/cmd/<category>/<Name>Controller` | relative `../command/<Name>Controller` (sibling of the spec) |
| **`commandContributions`** | `<category>/<verb>.yaml` | `world/<sphere>/<locality>/cmd/<verb>.yaml` |

A `controller:` value is a **path resolved by one rule** — no domain
special-case (`CommandDefinition.resolveController`): a value starting
with `/` **is** the `/`-rooted template path; otherwise it resolves
**relative to the spec file's own directory**. So a domain-local spec in
`.../cmd/` names its controller `../command/<Name>Controller`, resolving
to `/world/<sphere>/<locality>/idea/cmd/<Name>Controller` — which both
names the pack's template row (`content/<that path>.yaml`) and is the
`class:` that row declares (guarded by the `controller-seeds.integrity`
test, which resolves specs against the pack content).

Discovery: a locality's `cmd/*.yaml` are installed as `command-view`
documents at `/world/<…>/cmd/<verb>` like any other view, and
`commandContributions` on the owning class references the view by its
`world/`-prefixed key (e.g.
`'world/terminus/city/university-avenue/cmd/blow.yaml'`). Nothing else
changes — the same YAML schema, controller skeleton, validators, and
template contract apply.

**The deciding test is reusability, not size or novelty.** If any other
object anywhere could plausibly afford the verb, it's a general
capability and belongs in `cmd/<category>/` (that's why `fold`, `unfold`,
and `switch` stay in the global `device` category — many gadgets fold or
switch). If the verb is meaningful only on one locality's fixture, it's
domain-local. The exemplars are **`blow`** (the Whistle) and **`tally`**
(the CrossingLog) in the University Avenue crossing bundle — each
inseparable from its one object, so spec, controller, and seed all live
under `world/terminus/city/university-avenue/` (`cmd/` + `idea/cmd/`)
beside `Whistle.ts` and `CrossingLog.ts`. (`wind` and `adjust` began there
and moved to the platform's `device` category when a second kind of
timepiece wanted them.)

**Who affords a verb is a separate question from where its spec
lives — and the answer is the *thing that performs the act***, declared
in **one place**: `static commandContributions` on that thing's class or
a mixin in its chain. There is no second, row-level record; a
`capabilities` entry names **no verbs**
([command-routing.md](./command-routing.md) § *There is ONE record of
verb affordances*).

Splitting by what performs the act is the discipline that keeps the
single record honest. The bar is the worked example: `pour` and `stir`
are banked into and worked on a **build**, so `ManualBuildMixin`
declares them for every vessel that buffers one (shaker, mixing glass,
cook pot); `strain` is the **strainer's**; `mix`, `serve` and `garnish`
are whole-drink acts done at the **station** (`BarStation` — the
back-bar and the well). An instrument that performs a distinct working
is a distinct kind of thing and gets a class, which is what a capability
pack ships anyway (`Muddler`, `Strainer`, `Anvil`, `Whetstone`). The
capability vocabulary itself stays open and verb-free — a kind is a
recipe-side requirement and a working, never a verb source (see
[crafting.md](./crafting.md)).

**Where a verb's spec lives follows the same rule: with the pack whose
content affords it.** The platform pack ships the verbs any trade's
instrument can confer (`pour`, `stir`, `heat`, `repair`, `salvage`,
`wash`) and the commerce pair (`retail/menu`, `retail/order`);
a trade's own steps ship in the trade's capability pack — hospitality's
`muddle`/`strain`/`garnish`/`mix`/`serve`, cooking's
`cook`/`plate`, smithing's `forge`/`hammer`/`quench`/`sharpen` — as
`content/<root>/cmd/<category>/<verb>.yaml` + `src/idea/cmd/<category>/`
controllers + `content/<root>/idea/cmd/<category>/<Name>Controller.yaml`
seeds (arcana's shape), named from that pack's own classes by the
`<root-sans-slash>/cmd/<category>/<verb>.yaml` key
(`trade/smithing/cmd/crafting/hammer.yaml`). ⭐ Because a pack's classes
name only its own views, **the kernel can never name a trade's verb** —
which is why `Whetstone` moved out of `/platform/thing/` when verbs
became statics. Appliance mixins with real behavior (the furnace →
`heat`/`light`/`douse`/`pump`) declare statics the same way. A commerce
object (a `CommerceMenu`) affords only its commerce verbs
(`menu`/`order`) — the menu is for ordering, not making.
A verb with no instrument at all is innate on `Avatar` — `do`, the
shell's runner for a named script, is one (it was `make` under crafting
and never made anything; see [scripting.md](./scripting.md)). See
[crafting.md § The offer](./crafting.md) for the table
and the parameterized specs (rate / control / technique).

### Aside: spec, parser, and the model

Today's parser is **`msh`** — the framework's tokenizer-driven shell
(see [command-parsing.md](./command-parsing.md)). The spec described
here is what `msh` binds against, but the spec isn't actually
parser-specific: it's the **model definition**. A YAML view declares
verbs, fields, types, scope, validators, focus policy — all of that
is "what the controller expects to be handed," not "how the player
expressed it."

Parsers are pluggable (`Parser` interface in `api/command.ts`). A
hypothetical NL / LLM parser could read the same YAMLs to know what
verbs and fields exist, then return a `{ bound: { command, model } }`
result that skips match/assemble entirely — the dispatcher runs only
resolve + execute. The same controllers fire either way; the spec
they consume stays one source of truth across input modalities. None
of that is built today, but with LLMs it's well within reach, and
the spec is shaped to make it cheap when someone wants it.

### ⭐⭐ A refusal is passed on, not worded (failure-model, 2026-11)

The object decides a refusal and its facts; the reason's ROW words it; the
controller does neither. A migrated controller's whole refusal path is:

```typescript
if (!answer.ok) return this.refuse(context, answer);
```

— the wordless form of `CommandController.refuse`, which takes a returned
refusal (`{ ok: false, reason, facts }`) or a thrown `Refusal` alike and
notes `refused`. The row is `<pack root>/reasons/<code>.yaml` (`facts:` and
a Liquid `says:`); a bare code is the platform's, a pack names its own by
the row's full path, so a pack adds reasons with no kernel change (forestry
ships `/trade/forestry/reasons/wrong-tool`). A protocol file still declares
the CLOSED union of kernel codes it answers, so the compiler lists them;
the exhaustive wording `switch` is gone, and *every code has a row* is
`lint:reason-rows`'s. `engagePlan`'s `onRefused` is optional for the same
reason: absent, a refused plan or completion goes to `context.refuse`. The
five-argument worded `refuse(context, topic, line, reason)` is the legacy
form the ratchet counts down.

### ⭐ A verb promoted behind a protocol — `dip` (ceramics D14)

When two trades turn out to perform ONE act, the collision ladder's rung 2
applies: unify behind an interface. `dip` moved from `trade-chandlery` to
`platform/cmd/crafting/dip.yaml` with a dumb
`DipController`: every bound bath — anything composing `DipBathMixin`
(`lib/craft/DipBath.ts`, the protocol and the mixin in one file), bound by
that mixin — is asked `dipPlanFor(req)` (the target rides the request),
and the first plan or refusal wins; when none answers (`null`) the
controller only words the refusal. The chandler's
`DipPot` plans its candle (a zero-length plan runs inside the command
frame, because the craft resolves from the actor's reach); a glaze or slip
tub (`CompoundingMixin`) lays a WET coat on the good's faces; glass's
`Melt` turns up a gather on the pipe (the named one, else the empty pipe in
hand — so a bare `dip` works). A dip leaves a LAYER: `dye` and `quench` are
their own acts. Grammar: `dip [<thing>] [inside|outside] [in
<bath>] [inside|outside]` — the face is a bare optional word that the
binder's lookahead skips when the next token is the bath's preposition.
The paint slate's reservation is honored: `dip` is the coat-from-bath
primitive; `paint` will be the brush. `knead` (W0) is the same promotion:
the VESSEL plans (`KneadVesselMixin.kneadPlanFor`, `lib/craft/KneadVessel.ts`
— a trough, a compounding tub, a temper pit); what is in the vessel
decides whether it is kneaded (stiff) or `stir`red (runny), never the
word: a compounding vessel answers both verbs (`kneadPlanFor` /
`stirPlanFor`) and refuses the wrong one `wrong-work`, naming the right
one (controller-liquidity W19).

⭐⭐ **One vocabulary for every act protocol** (`lib/craft/ActPlan.ts`,
ceramics review 2026-10-28). A planned act answers an `ActPlan` (duration —
`0` runs now, in the command frame — effort, the facts the begin words
need, and an `onComplete` that may itself return a refusal), an
`ActRefusal` (`{ ok: false, reason, facts? }`), or `null` = *nothing to
say*, and the controller asks the next candidate or words a refusal from
what is there. An instant act (`impress`, `turn`)
answers an `ActOutcome` (`{ ok: true, facts }`) or an `ActRefusal`.
⭐ **No `Mml` on any of them** (controllers-are-io D4): each protocol
declares a closed reason union, and the controller words it in an
exhaustive `switch`. Every controller engages a plan through ONE routine,
`CommandController.engagePlan(context, plan, words)`. Each protocol is a registered marker
mixin named for what the object IS — `DipBathMixin`, `KneadVesselMixin`,
`ShapeableMixin` (and `FormingMixin` for an instrument), `CarvableMixin`,
`ImpressibleMixin`, `TurnableMixin`, `HandWorkedMixin`, `StrikingDieMixin`
— with a default hook, detected by `MixinApi.isX` (never a method probe),
and, where the view is the kernel's, affording its verb on the class. A
planner is `<act>PlanFor(req)`, the target inside the request. (`cut`'s
`Cuttable`/`CutPlanner` speak the same plan types; their detection is still
by shape.)

### ⭐ A platform verb over a pack's keeper — `power` (power-utility D15)

The other way a platform verb reaches what a pack ships is the **`analyze` ↔
`Reading` split**: the view and a dumb controller are the platform's, and
the pack answers through a **kernel protocol** on a row the kernel finds by
its branch. `analyze` asks a `Reading` row (`<root>/idea/reading/<channel>`);
`power` asks a **`MeterKeeper`** row (`<root>/idea/meter/<kind>`).

⭐ **And a pack's APP can afford that platform view** (owner ruling
2026-12-03). `power` was first person-innate (`Persona`, `self`); the owner
moved it to an app — Terminus Power's, free on the Exchange — because a meter
is not a player-specific concern. An app's verbs are declared by its class,
and a kernel class may name a platform view, so the shape is `BankApp`'s: a
kernel app class (`PowerApp`, `self: ['platform/cmd/energy/power.yaml']`)
and the pack's two rows — an App row on that class (`appName`) and a store
listing (`content/apps/<key>.yaml`). The pack names the kernel class; the
kernel names no pack. No new substrate kind: an app class, a row and a
listing are the Exchange's shipped shapes.

- The view is `platform/cmd/energy/power.yaml`, afforded by `PowerApp`
  through `self`; one controller per subcommand (`PowerController`,
  `PowerOrderController`, `PowerEnrollController`, `PowerWithdrawController`,
  over `PowerControllerBase`). A verb-scoped option, `--at <premises>`, picks
  among several meters.
- `MeterKeeperMixin` (`lib/supply/MeterKeeper.ts`) declares four methods —
  `meterFor`, `placeInOrder`, `enroll`, `withdraw` — each taking a
  `MeterWhere` (where the giver stands, the `--at` words as typed) and
  answering the shipped outcome shape, `{ ok: true, facts }` or `{ ok:
  false, reason, facts }`. A reading's facts are a plain-data `MeterView`,
  so the kernel never imports the pack (the `SupplyReport` rule). The
  defaults refuse `no-meter`.
- The controller builds the `MeterWhere`, asks `ReadingCatalogue.
  meterKeeper('power')` (the roster, stood up on use — see
  [instrumentation.md](./instrumentation.md)), calls **one** method, and
  renders the answer or `return this.refuse(context, answer)`. With no
  keeper installed the answer is `no-meter` — a **platform** reason row,
  because it must word itself with no pack present; every other refusal is
  the pack's row.
- The keeper decides everything: which meter the call means (the premises
  you stand in if yours, else the one you hold, `--at` for one of several —
  [energy.md](./energy.md)), whose meter it is (`AccessApi.canAtPath`
  against the premises' title), what a word names (matched against the
  meter's own lines, since a meter's appliances may stand in places that
  are not loaded and MQL finds only runtime Stuff — so the appliance
  argument is a plain `string`), whether a utility serves the premises.

A gas or water meter would be a second keeper row and no new verb.

### `shape` (ceramics W4) — the same rung

One act — forming a soft material into a form — promoted from `trade-glass`
behind `lib/craft/Shapeable.ts`: the INSTRUMENT plans
(`FormingMixin.shapePlanFor` — the blowpipe, the potter's wheel, the brick
table; `FormingMixin` affords the verb), else the MATERIAL by hand
(`ShapeableMixin.shapePlanFor` — clay coils, and a lump in your hands
affords `shape`).
`shape [<material>] [with|on|at <instrument>] [into <form…>]`, the form
greedy and last; with no `into`, the material arg's word IS the form, so the
glassblower's `shape bottle` binds as it always did.

### `carve` and `impress` (ceramics W4) — the same rung

- **`carve`** moved from `trade-carpentry` to `platform/cmd/crafting/carve.yaml`
  (`carve <part> [on <target>] [from <stock>] [with <edge>]`). The thing
  named ON, else FROM, is asked one request; a `CarvableMixin` plans its
  own carving (`carvePlanFor`) — a leather-hard pot turns a foot, trims,
  cuts a design (`GreenwareMixin`), a mould cuts a riser, a board or a
  blank a founder's pattern (`PatternStockMixin`) — and says itself why
  not. When it has nothing to say (`null`) the controller runs the generic
  carving-RECIPE path (one item of wood, an edge, no heat) with that thing
  as the stock. The controller knows no pattern (B103);
  `CarvableMixin` affords the platform view. The forms are `carve haft`,
  `carve peg from the blank`, and options for the rest: `carve handle --with
  billhook`, `carve pattern from board --of sword --for bronze` (D9).
- **`impress`**, new: `impress <pattern> on|in|into <medium>`.
  The MEDIUM (`ImpressibleMixin`) answers `takeImpression` — a leather-hard pot takes
  the device the pattern's face bears (`MarkedMixin.takeDeviceFrom` — a
  tool that bears none leaves a dent); moulding's media take a whole impression (W7). A press is a
  moment: it runs in the command, and a refusal is the medium's own words.
- **`hammer <blank> on <die>`** stays smithing's: an anvil that is a
  `StrikingDieMixin` (the kernel's, because the die is smelting's and
  smelting depends on smithing) answers `strikeWith(blank, blowJ, by)`, and
  it decides what the blow made. ⚠ It is not an impression — a strike needs
  the hammer's blow energy, which `impress` does not carry.

## YAML view — top-level shape

Every YAML declares one `CommandView`. Required keys: `verbs`, `category`,
`controller`, `description`. After that, pick exactly one of `args`
(flat verb) or `subcommands` (subcommanded verb) — having both is a
load-time error. `options` is optional at every level.

```yaml
verbs: [look]                 # ONE word (lint:one-word)
category: perception          # = the cmd/<category>/ directory (lint:command-views)
defaultAliases: [{name: l}]   # optional; see below
controller: perception/LookController  # category/Name; resolves to /platform/idea/cmd/perception/LookController
description: "Examine your surroundings or an object"
help: |                       # optional; multi-line player-facing prose
  With no target, `look` surveys your whole location. Give it a
  target to examine one thing closely.
examples:                     # optional; sparing — see "Help content"
  - cmd: look at the lantern
    note: Examine one object up close
args:                         # OR `subcommands:` — never both
  - name: target
    type: object
    required: false
    scope: ["$focus", "reachable"]
    updates_focus: extend
    prepositions: [at]
    default: "$focus"
options:                      # optional; verb-scoped
  long:
    short: l
    type: boolean
    description: "Verbose output"
```

A zero-arg verb (e.g. `ping`) has neither `args` nor
`subcommands` — that's fine.

### ⭐⭐ One view, one word (controllers-are-io D16)

`verbs:` is a one-element list and a controller is named by the views of one
verb — `lint:one-word`, three counts, all zero. A synonym is a second
vocabulary for one act: the player learns a word `help` never teaches, a
script works with one and an alias table with the other, and every collision
check has twice the surface. Which word: the plain English a player says;
where the file's word was the rarer one, the file moves (`light`, not
`ignite`; `plow`, not `plough` — American English).

⚠ When a word used to choose a behavior (`shake` vs `stir`, `dive` vs `swim`),
the behavior moves to what it is ABOUT: the vessel names its own working (the
tool is what knows — `Technique`), and `descend` goes down. A word split across
controllers is a base plus one controller per verb (`EquipControllerBase` →
`EquipController`, `WearController`, `WieldController`), and `context.verb`
decides nothing.

### `defaultAliases:` — a shortcut, declared on the view

`defaultAliases: [{name, description?, body?}]` beside `verbs:`. The criterion is
narrow on purpose: a one- or two-character MUD-standard shortcut for a verb
typed many times a session (`l`, `h`, `?`, `'`), and nothing else. Reached
only while the view is afforded; `alias unset` tombstones it, persisted; scripts
use real verbs. ⭐ `body:` states the whole line when it is more than the verb,
and must begin with the view's verb (`lint:one-word` (c)): `query`'s view mints
`i` and `inventory` → `query --ledger me:i` (size-and-carrying W10h — there is
no inventory verb; the player's words are appended, so `i --weight` works).
See [shell-alias.md](./shell-alias.md).

### Verb folders and sub-areas (row-folders, 2026-12)

A verb with three or more controllers keeps them, their base and their tests in a folder named for the verb
(`stream/rodney/`, `banking/house/`). A category whose views or controllers would exceed 25 splits into
sub-area folders, the same names on the view side and the controller side (`social/speech|people|gathering`,
`inventory/wearing|planting|cordage`), with a verb folder inside its sub-area. `category:` is unchanged — it
names the category, and `help` still lists by it; the folder only organizes.

### `category:` (D24)

Required on every shipped view: the verb's category, equal to its
`cmd/<category>/` directory (`lint:command-views`), so the directory stays the
convention and the field the data. `help` groups by it and the affordance
radial slots by it.

A **domain-local** view (`world/<sphere>/<locality>/cmd/<verb>.yaml`) sits in no
category directory; it names **the category the verb would have in the platform
taxonomy**, which must be a directory some view sits in. Today: `blow`
`tally` → `device` (operating a built mechanism); `stall` → `retail`;
`remodel` → `crafting` (`paint`'s); `lease` `unlease` `provision` `unprovision`
→ `civics` (tenure over titled property, beside `title`).

> ⭐⭐ **The collision doctrine is a TRANSPARENCY rule, not only a
> tidiness one** ([lens #62](../lenses/62-transparency.md), 2026-09-30).
> *“Simple enough that with practice players use it without thinking”* is
> better read as **consistent enough to become fluent** — nobody claims
> `git` is transparent, yet an expert stops thinking about it — and
> **inconsistency is precisely what blocks fluency.** ⚠ It also gives the
> ladder a budget: **the verb is diegetic, the syntax is not**, so every
> sigil and flag is transparency spent, and `source::verb` should say what
> it buys.

### ⭐⭐ Choosing between them — and what a collision is telling you

The mechanical rule above (`args` **or** `subcommands`, never both) says
nothing about *which*. The rule that decides it, stated once:

> **A bare verb is something your body does. A subcommand is something
> you operate.**

**This is not a preference — it is what the shipped roster already is.**
37 of the ~250 command views take subcommands, and the list is uniform:
`bank` `house` `reserve` `wallet` · `government` `title` `office`
`committee` · `settings` `var` `alias` `cockpit` `prompt` `errors` ·
`chat` `contacts` `forum` `group` `notify` `party` `soul` `subject` ·
`stream` `tune` `watch` · `git` `help` `press` `wiki` `job` `equip`
`fight` · `analyze` `measure` · `pack` `player` `wizard`.

**Every one is a system you operate or a register you consult. Not one is
a bodily act.** The other ~213 — `pour`, `stir`, `milk`, `shear`, `hew`,
`sit`, `look` — are things a person does with their hands, and none of
them is subcommanded.

⚠ **The "subcommands feel immersion-breaking" objection is correct, and
it is the rule working.** They feel wrong on a bodily act *because they
are wrong there*: nobody in the fiction says "title buy," but nobody says
"open the ledger and record a purchase" either — it is an interface to an
institution, and reading like one is honest. The same construction on
`pet cat` would be a lie about what the player is doing.

#### ⭐⭐⭐ A collision is evidence, not an accident

> ⭐ Read with [lenses/31-action.md](../lenses/31-action.md), which puts
> this doctrine against Schell's argument that text adventures died of a
> promise their vocabulary could not keep — *his parser's vocabulary was
> hidden; ours is data.*

The real objection is that **you cannot know a name will collide until it
does** — and the answer is that you do not have to:

> **A verb collision is evidence that one of the two is on the wrong side
> of the line.** Resolve it by working out which one, not by prefixing
> both.

⚠ **Do NOT pre-emptively subcommand to reserve a name.** That is what
makes subcommands feel excessive, and the cost is real: a subcommanded
verb is longer to type, harder to discover, and buys nothing until a
second claimant exists.

**The worked example, live as of 2026-09-08.** `stay` was an alias on
combat's `intervene`, and pets wanted it for speaking to an animal. Asking
which side each sits on answered it immediately: telling a companion to
stay is **your voice, to an animal in front of you** — bodily, bare verb.
Combat's is a **standing tactical instruction**, and combat's own
doctrine is already *set-policy-then-watch* — a surface you operate. So
the bare verb goes to the animal and the tactical sense belongs with the
policy surface, which is where formations already live. **Nobody had to
predict the collision; the collision did the work.**

⭐ The general shape: when two claimants appear, one of them almost always
turns out to have been a systemic act wearing a bodily verb's clothes.
Duplicate verbs across packs remain fine where the *argument* separates
them (`butcher` a live animal vs a carcass); this rule is for when it
cannot.

#### ⭐⭐⭐ When both are bodily acts — which trade keeps the word

The rungs above resolve a collision when one claimant is a **systemic
surface** (subcommand it) or when the **argument separates** the two
(`butcher` a live animal vs a carcass — both keep the verb). They do not
cover the harder case the glass build hit at the 2026-10-08 master merge:
**two bodily acts, in different packs, that the argument does not separate
and that genuinely model different mechanics.** English is full of one
word with several meanings, so this is not rare. ⚠ **First-come is never
the answer** — the branch that merged first holds no claim the other
lacks. Work down these, in order; the order is the point.

1. ⭐ **Can they unify? (Consistency — the ladder's first question.)** A
   verb should model *one* thing, so if the two claimants are the same
   act, they are one verb: fold them behind one interface. But a shared
   word over genuinely *different* mechanics cannot be unified without
   lying about one of them — mining's `drive` (cut a level through rock;
   since controllers-are-io D20 the view and controller are `drift`)
   and a vehicle's `drive` are not one act. **The tell:** if unifying would
   need a guard that re-asks *which mechanic is this*, the models are
   distinct and one claimant must take a different word. Which one is rungs
   2–3. ⚠ This example used to be `dip` a wick vs `dip` a pipe, and it was
   REVERSED (ceramics review, 2026-10-28): once the BATH plans the dip
   (`DipBathMixin`), nothing re-asks which mechanic it is — the pot plans a
   candle, the tub a coat, the melt a gather — and a gather is a layer the
   pipe accretes, dip by dip. A protocol where the *object* plans can make
   one act of what a guard-in-the-verb could not.

2. ⭐⭐ **Generativity — the word stays with the definition future content
   builds on.** Ask of each meaning: *is this a platform primitive other
   content will extend, or one trade's dead end?* The generative meaning
   keeps the plain word; the trade-specific gesture yields. Worked at the
   glass merge, twice:
   - `dip` as **dip-coating** — immerse to accrete a layer whose material
     is *derived from the bath*, the bath chosen by a recipe row
     (galvanising, wax-sealing, lacquer, confection-enrobing,
     dip-moulding all reuse it) — is the primitive. Glass's
     *wind-a-gob-onto-a-pipe* is one trade's act. Chandlery keeps `dip`.
   - `gather` as a member of the **taps yield-verb vocabulary**
     (`milk` · `shear` · `rob` · `tap` · `gather`, one idiomatic verb per
     living yield, each a thin `TapActController`, scaling with every new
     species) is the primitive. Glass's act is, again, the same single
     gesture. Ranching keeps `gather`.

   So glass yielded **both** generic words and took its own term of art,
   **`gob`**. (⚠ Since reversed: once the bath planned the dip, glass's
   gather became a `dip` and `gob` an alias of it, and one view, one word
   deleted the alias — controllers-are-io W6. The rung still reads true.)
   The lesson generalises: a trade's hand-gesture is rarely the
   generative primitive — the system it feeds (dip-coating, the taps
   vocabulary) is, and the system should keep the plain word.

3. ⭐⭐ **Accessibility — would the real practitioner accept how the game
   names their trade?** Not a consistency axis; a *player-expectation*
   one. Would a glassblower, a chicken-keeper, a chandler recognise their
   craft and feel no friction? Three rules:
   - **Layman's language is the default, and usually right even for
     specialists.** *“dip candles”* and *“gather eggs”* are plain English
     that *also* satisfy the tradesperson — keep a word where it does both
     jobs. This is often the real reason the generative side (rung 2) also
     wins: the accessible word and the primitive are the same word.
   - **An act with no plain-English verb legitimately takes a term of
     art.** There is no layman word for winding molten glass onto a pipe —
     the one a layperson reaches for, “dip”, is the wrong mechanic *and*
     spoken for — so `gob`, jargon, is the honest register. The act is
     inherently *talking shop*, and a term of art carries what plain words
     cannot: register, authority, the trade lexicon vs the consumer one.
   - **Obscure terms earn no bonus.** Jargon is not more correct for being
     specialist. It wins only when it carries meaning plain language
     cannot, or when no plain word fits — never reach for it just to sound
     authentic.

⚠ The outcome is recorded by **renaming one view**, never by an
allowlist row: `KNOWN_COLLISIONS` (the shipped-before-the-gate backlog)
emptied when `pour` unified and the constant is deleted; since
controllers-are-io D17 two views of one word either prove disjoint by
shape (§ `prepositionRequired:`) or fail `lint:verb-collisions`
(`check-verb-collisions.ts`).


**Worked: `mark` (tracts build, 2026-10-31).** Ice's `mark` scored a
cutting grid; farming's draws a field boundary on held ground. Rung 1
would have made one view carry both grammars (`as <share>` and `with
<tool>`) and the controller ask which. Rung 2 decided it: *marking a
boundary on held ground* is the primitive other content extends (pens,
plots, claims), and scoring ice is one trade's gesture with a plain word
of its own. Ice yielded — not to `score`, which the platform already
claims (`social/score`), but to **`groove`**, what an ice plough did.
`cut marked` keeps its word: "marked" is the ice's state.

### `async:` — detach the controller from the giver's input chain

An optional top-level `async: true` (default `false`) makes the verb
run **async**: its controller body detaches from the giver's own input
chain at accept-time, so the giver's prompt frees immediately and the
single dispatch-response envelope fires late. See
[command-routing.md § Async dispatch](./command-routing.md#async-dispatch--detaching-the-controller-body)
for the mechanism. Two things to know as an author:

- ⭐ **A verb never waits on a holder; combat's tick is the one budgeted
  clock** (size and carrying D-W10-13). A command resolves at once; a
  hand act's holder cost exists only inside a live fight, as the switch's
  guarded beat.
- **Sync (the default) is already per-giver, never global.** A sync
  command blocks only the giver's own next command, not other players'
  input. You don't need `async` to avoid stalling the room — only to
  free the *giver's own* prompt while a long command of theirs runs.
- **Async output arrives out of order** — the controller's Scene lands
  *after* the prompt is back. So `async: true` is only for commands
  where that's acceptable (a long script, a background job) — **never a
  command whose value is an immediate in-place response** like `look`.

A player overrides the verb default per invocation with the reserved
framework flags **`--async`** / **`--sync`**, recognized on any verb
(you declare nothing). The names `async` and `sync` are therefore
reserved: using either as an option or arg name is a load-time error.

⭐ **`--strict` / `--loose`** are reserved the same way (D23): on any
verb, `--strict` forces every slot's `onFiltered:` to `error` (a match
discarded for the wrong kind refuses the line) and `--loose` forces
`take`, for that one invocation. `strict` and `loose` are reserved
names too. (`reload --strict` became `reload --force`.)

⭐ **`verb@source`** needs nothing from the view either: `wind@me:i:watch`
keeps only what the watch affords and the watch fills the first object
slot whose `requires:` it satisfies. See
[command-routing.md § `verb@source`](./command-routing.md).
`async` is *not* the engagement framework — a durative in-world action
with slots / cancel / abort uses `SchedulerApi` (see
[activity.md](./activity.md)), for which `async` is a no-op.

### ⛔ `testOnly:` — a verb that exists only in a test world

`testOnly: true` marks scaffolding (today the one `testharness` view).
The view installs everywhere like any other `command-view` document,
but the command loader admits it only when
`SecurityApi.isTestEnvironment()` (the wire runner's
`SAXONBERG_TEST_WORLD=1`, or a unit test): in a world somebody plays in
the dispatcher has no definition, so the verb is unknown and never in
`help` or the affordances, and a CMS `reload` cannot sneak it in.
`preloadAll` counts such a view as **withheld**, never failed, and the
boot logs one line naming them. Pair it with the
`requiresTestWorld` validator so the gate sits in the view's own data
too.

### ⭐ `compellable:` — may another body's code ask you to run it?

`never` (the default, and the right answer for nearly every verb) or
`consent`, on the verb or on one subcommand (`title buy`). Another body's
code — a realtor, a scripted NPC — that runs a command on YOUR body is
refused unless the verb says `consent` AND its controller class declares
`static compellable = true`; then your own client is asked, every time,
worded by the engine from the line: *"The realtor would have you run
`title buy lot-7`. Let them?"*. `help` prints *"Another character may ask
you to do this; you are always asked first."* under such a verb. ⛔ Speech,
conferral, membership and giving title or money away are never
compellable, whatever a view says — `lint:compellable` holds the class half
and the never-list. Rule and refusals:
[call-security.md § Compulsion](./call-security.md).

### ⭐ `agents:` — may an agent run it? (the MCP build, 2026-12)

`refused` or `allowed`, on the verb or on one subcommand; **absent means
allowed** (opt-out, as ruled). A command reached through a personal access
token — typed through the MCP's `run`, inside an alias, or in a `do`
script an agent started — is refused before validators, binding and the
controller when its view (or the subcommand that claims the line) says
`refused`: *"Refused: `say` can't be run through an agent."* `allowed`
exists only so a subcommand can reopen a view the view marks — `chat`
refuses its line-sending fallthrough at the view and reopens `list`,
`join`, `who` and the rest. `help` prints *"This can't be run through an
agent."* beside the `compellable` line (or, for a view whose bare line form
alone is refused, *"The bare form can't be run through an agent."*). `lint:view-keys` pins both values;
a misspelled key would otherwise be silent.

⚖ The rule for marking (lens 4, *players stay players*): what IS playing
is refused — fighting, voting, speech and emotes, chat lines — and
operating and administering stay open. The platform's marked views and the
ones deliberately left open are listed in
[access-tokens.md § Commands that refuse agents](./access-tokens.md). A
pack marks its own playing verbs the same way.

### A manner is an option — `wash --hard`

`scrub` was `wash` with more time in it, so it is `wash <x> --hard` (the
`cut.yaml` boolean-option precedent): `--hard` reads as three washes' worth
with a brush, half that by hand, and the `brush` slot is `wash`'s.

## Help content — `description` / `help` / `examples`

Three authored fields feed the in-game `help` browser
(`HelpTopicController` → `CommandDefinition.getHelpText()`). The governing
rule: **author intent, generate mechanics.** Anything the spec already
encodes — syntax, options, prepositions, aliases, the subcommand list
— is rendered automatically; authored prose must not restate it.

| Field | Scope | What goes in it |
|---|---|---|
| `description` | verb + subcommand | One line. The verb-list summary and the help header. |
| `help` | verb + subcommand | Multi-line prose: what the verb does, *when* a player reaches for it, gotchas. Hard-wrap ~68 cols (the renderer does not wrap). Blank lines separate paragraphs. Backticks render literally. |
| `examples` | verb + subcommand | A list of `{cmd, note}` worked invocations. **Sparing by convention.** |

### What `getHelpText()` generates for free

Don't hand-write any of this into `help` prose or `examples` — it's
synthesized from the model on every render:

- **Syntax** — `verb [at] <target>` from `args` (positional
  optionality, greedy, and each field's `prepositions` as a leading
  `[at]` / `[at|on]` marker).
- **Options** — an `Options:` block listing each option's short/long
  forms, value placeholder, and `description` (verb-level and
  per-subcommand).
- **Aliases** — the `Aliases:` line (alternates only; the primary verb
  is the header).
- **Subcommands** — the `Subcommands:` block with each subcommand's
  usage + `description` + `help`.

### When `examples` earns its place

Because syntax/options/prepositions/aliases are generated, an example
is only worth authoring when a **concrete** invocation teaches
something the skeleton can't — the convention is **at most ~2 per
command file**:

- multi-object ordering (`give the lantern to bob`, `put coin in pouch`);
- two-arg phrasing where order matters (`whisper bob meet me at noon`);
- non-obvious subcommand / option argument shapes
  (`settings set workspace.tree source`, `chat join gossip`).

A single-target verb whose `help` + generated syntax already says it
all (`drop`, `stand`, `ping`) carries **no** examples. For a
subcommanded verb, place each kept example on the subcommand it
illustrates, not at the top level.

`help search` indexes `verbs` + `description` + `help` + every
example's `cmd`/`note`, so authored prose is full-text discoverable.

## ⭐⭐ `unreachable:` — why this verb is conferred by nothing, on purpose

A top-level key beside `verbs:` / `controller:` / `description:`, and a
**declared property of `command.schema.json`** (pattern
`^(exemplar|awaiting:[a-z0-9-]+)$`), so a typo fails at boot.

`lint:reachability`'s arm A requires every view in the game to be named
by a `commandContributions` static somewhere — a zero invariant — **or**
to carry this key saying why not. The three that carry it today are
`lock`, `unlock` (held on `base-class-narrowing-slate` § I9: their arg
gate is `requires: LockableMixin`, and the Exit subclasses holding the
real locks compose no such mixin, so the verb could only ever refuse) and
`fly` (no `media: ['air']` exit, no flying species, no composer of the
mixin).

⭐ `fly` is the instructive one, because it is the single case where
*afford statically, decline diegetically* does NOT apply: the refusal
would point at nothing that exists in any form, so it would teach
nothing. `swim` was the opposite case and is conferred — the exits, the
body plan's mode list and the controller were all already there and only
the enablement host was missing.

⚠ Declaring the key AND conferring the view with a static is also a
failure. One of the two is a lie.

⭐ **The gate and the conferrer are two decisions, and the second is the
one that gets forgotten.** Of the fifteen dead views the reachability
sweep opened on (2026-10-07), the timepiece verbs — `wind` and `adjust`,
then one locality's views — had never run: the watch's class reasoned
correctly that the capability gate belongs on the movement's mixin
and concluded that it need contribute none, picking the gate and no
conferrer. The rule: **a mixin confers the platform's views itself**
(`WindableMixin` offers `wind` and `ClockDriftingMixin` `adjust`, now the
platform's), **and a view a pack ships is conferred by a class or mixin in
that pack** — the kernel may never name a pack's view.

The key is inert at runtime: same verbs, same controller, same bound
model, and it is neither an arg nor an option
(`CommandDefinition.unreachableKey.test.ts`). The row-side twin is an
undeclared top-level key, because rows have no closed schema — see
[templates.md](./templates.md).

## Positional fields (`args:`)

`args:` is an **ordered array** — index 0 is positional slot 0, index
1 is slot 1, and so on. The `name` becomes the model field key.

Three load-time invariants enforced by `CommandDefinition.validate`:

1. **Field-name uniqueness** across positionals and options at every
   reachable scope (mutually-exclusive subcommands are exempt).
2. **Greedy must be last.** A `greedy: true` arg is the final entry in
   its `args:` array.
3. **No required-after-optional.** A `required: true` arg cannot
   follow a `required: false` arg in the same array.

### `type:` — what the field holds

| Type | Bound value | Notes |
|---|---|---|
| `string` | the raw token text | no coercion; an open word (a key, a name, prose when `greedy`) |
| `enum` | one of the slot's `values:`, in its canonical spelling | ⭐ a closed word list — see below; `values:` is REQUIRED here and REFUSED on every other type |
| `number` | `Number(token)` | coerced for options AND positionals (since controller-liquidity W1); a required one refuses a non-number at bind, an optional one leaves the word for the next slot |
| `duration` | game seconds | ⭐ written `90s` · `15m` · `2h` · `1h30m` · `3d` · `90 seconds` · `2 hours`; a bare number is NOT a duration (seconds or minutes? the view refuses to guess) |
| `boolean` | `true` / `false` | usually used on options, not positionals |
| `object` | an `MqlOneResult` wrapper around a single Stuff | runs `MqlApi.resolveOne` |
| `objects` | an `MqlManyResult` wrapper around a Stuff list | runs `MqlApi.resolveMany` |
| `object-list` | an array of `MqlManyResult`, one for each name typed | runs `MqlApi.resolveMany` once a name; positionals only |
| `struct` | a plain object (`Record<string, unknown>`) | structured-input only — text input is rejected |

For `object` / `objects` the controller reads `model.field.stuff`
(plus optional `via`, `raw`, `prep` — see
[mql.md](./mql.md#mqlresult-wrappers)). `stuff` is `null` (singular)
or `[]` (plural) when MQL produced no match — that's a normal
outcome, not a shape error. The controller decides what no-match
means in its domain (see the example controllers).

`multiple: true` is for non-MQL fields where repeated occurrences
should accumulate. Don't combine it with `type: objects` — the
plurality is the type.

#### ⭐ `type: object-list` — several names, each looked up by itself

```yaml
- name: ingredient          # cook pizza with olives, "black mushrooms" and ham
  type: object-list
  prepositions: [with]
  prepositionRequired: true
```

Use it when the act needs to know **what answered to each name**: which one is
missing, how many of each, or that two jars of olives are one ingredient. MQL's own
comma (`olives,ham` in an `objects` slot) is one question with one flat answer: a
name nothing answers to is simply not there, and no name in it takes a count. A
list is not prose, so it is never `greedy`, and it is not MQL's to split: the
command line does that, on its own words, and MQL is asked for one name at a time.

- **What starts the next name**: a comma, with a space after it or without
  (`olives,mushrooms`), outside quotes, not escaped and with no bracket left open; or an unquoted *and* between two names.
- **What does not**: a comma in quotes, in brackets or behind a backslash. `me:i:[a,b]`
  and `"salt, pepper"` go to MQL whole, where a comma is its own union,
  and **every thing the query finds is a value**. Of what answers to one plain
  name (`salt`: a sack and a crust) any will do, so that is one value.
- **A name with a space in it is quoted**, as on every other slot; forgotten, the
  quote hint offers the line, each name in its own quotes.
- **What the controller gets**: `model.ingredient` is `MqlManyResult[]`, one for each name in
  the order typed: its `raw`, its `stuff` (empty when nothing answered, so the act can
  say which) and its `quantity`. `CommandController.namesListed` reads them as plain
  `{ word, stuff, asked? }`, the word without its count.
- ⭐ ***and* inside a name wins it back** (`bread and butter`): bare words joined by
  one are asked for together first, by the ordinary query, and the longest run some
  thing answers to by its whole name is one name.
- **Each name has its own count** (`2 onions and 3 olives`), which is MQL's.

### ⭐ `type: duration` — one reading, game seconds (naming overhaul D-C6)

A duration slot binds **game seconds**, read by `GrammarApi.parseDuration`
— the same reading the script `wait`/`every` and the world clock take, so
a length of time is written one way everywhere (`90s`, `1h30m`, `2 hours`,
`a week`, `two days`). The view states what it will take:

```yaml
- name: span
  type: duration
  granularity: day     # minute · hour · day
  min: "1 day"         # min: / max: are written durations
```

Words that are no duration, a value off the granularity, or one out of
bounds is the one refusal row `bad-duration`. The slot works as a
positional (`rent canoe for a week`) and may be two words wide (`--for 2
hours`). A controller never parses time words — `lint:hand-matchers`
counts one that does. ⚠ The stream verbs are the named exemption: they are
out of character and on the wall clock, and keep `StreamApi.parseDuration`.

### ⭐ `type: enum` — a closed word list (controller-liquidity D1)

An arg or option that accepts only certain words is `type: enum`, and
lists them in `values:`:

```yaml
- name: setting
  type: enum
  values: [wide, open, half, low, banked]
```

⭐ A closed word list is a **type**, not a string with a constraint
(owner ruling 2026-11-10 — D1 first shipped it as `values:` on a
`type: string` slot; *"isn't that just an enum type?"*). So the schema
(and `CommandDefinition.validate()` behind it) requires `values:` on
`enum` and refuses it on every other type, and an enum slot is never
greedy and never takes a quoted name.

The match is case-insensitive and the canonical spelling written here is
what binds. Anything else is refused **by the view**, before a controller
is cloned, with the set named — *option --width: 'medium' is not one of
wide, open, half, low, banked*. `default:` must be one of the values
(load-time). `help` renders the set in place of the placeholder
(`--width <wide|open|half|low|banked>`). A controller that refuses an
out-of-set word itself, or keeps a word→value table for one, is carrying
the view's job (`StyleController` and `CockpitShelfController` did, until
controller-liquidity W7b moved both sets onto the view; W22 made them `type: enum`).

### ⭐ Reach is one rule — there is no `depth:` (size-and-carrying D17, 2026-11-11)

⚠ `depth: top | open | deep` and the reserved `--top` / `--open` /
`--deep` flags (controller-liquidity D4) are **gone**; the reserved
framework flags are `--async`/`--sync`/`--strict`/`--loose` again. An
object slot binds by one rule: **the nearest thing the giver perceives
wins** — the scope tries in order (`person` → `here` → `peers`), and inside
the person the tiers hand · ready · packed (`PerceptionApi.reach` emits
them in that order; [mql.md § Reach is one list and ONE
rule](./mql.md)). Every scope try passes `PerceptionApi.perceived` before
the cardinality policy, so a covered thing is never a *which one?*; the
head ordinal (`2nd knife`) counts after it.

**The refusal fires after binding**, from the slot's validator: put
`/lib/command/validators/canReach` on any slot whose act puts a hand on
what it names (`get`, `eat`, `drink`, `sip`, `fill`, `pour`, `read`, the
`inventory` verbs). It refuses in the object's own words —
*"The box is shut."* (`enclosed-shut`), *"The rucksack is on your back —
take it off first."* (`packed`), else *"you can't reach …"* — and passes a
feature of the place you stand in (a match through a detail or a held
substance on the room). `mustNotBeShutAway` is folded into it and
deleted. Inspection verbs (`look apple`) carry no reach validator: the
apple in your shut box is yours to look at.

### `readies:` — retired (size and carrying W10, 2026-11-14)

*Retired W10, 2026-11-14 — an instrument is used where it is; `canReach` is
the gate.* The field brought a bound tool to the giver's hand before the
controller ran, putting away whatever was in the way — a behavior no
player could predict from `help`. Now a tool is used where it sits (in
hand, in an open holder on you, within reach) and stays there; a tool arg
carries `validators: [canReach]`, whose refusals name the next command
(*"Your pouch is shut — `open pouch` first."* / *"Your rucksack is on your
back — take it off first (`remove rucksack`)."*). The schema refuses the
key (`additionalProperties: false`), so a view still carrying it fails
`lint:command-views`. ⭐ **The command def predicts everything a command
does** — no implicit interpreter acts; a player's convenience is an
option, an arg, a verb they know, or their own alias/`def`.

### `type: struct` — structured-input-only fields

For verbs whose input includes a client-composed payload (a code-
editor buffer, a form-field bag, anything richer than tokens can
faithfully represent), declare the field `type: struct`. The bound
value is whatever plain object the structured-form ingress
delivered, opaque to the matcher.

```yaml
verbs: [compose]
controller: ComposeController
description: Compose an authoring payload
args:
  - name: doc
    type: struct
    required: true
    schema:
      type: object
      required: [title]
      properties:
        title: { type: string, minLength: 1 }
        body:  { type: string }
      additionalProperties: false
```

Three rules:

- **Text input cannot bind a struct field.** A struct positional
  encountering a token (or required-and-absent) yields a shape error
  pointing the player at structured input: *"field 'doc' requires
  structured input; cannot bind from text"*. Same for struct
  options on `--name=value` text input.
- **Structured input is the channel.**
  `CommandApi.assembleFromStructured({ verb, fields: { doc: {...} } })`
  drops the value straight onto `model.doc`. This is the path
  widget / editor clients use; nothing extra to wire.
- **Schema validation is opt-in.** An optional `schema:` block
  carries a JSON Schema fragment ajv runs against the structured
  value at the coercion step. Failures yield a friendly error
  pointing at the offending property (`doc.title: must be string`).
  Custom `validators:` paths still fire as usual after the schema
  pass.

Stuff references on a struct payload still ride as MQL strings
(`'#abc123'`, `'/platform/agent/Avatar/foo'`) — raw `Stuff` object references
through any channel would bypass MQL's permission/visibility
filters and the inter-stuff "address via MQL" contract. If a
struct field's schema declares a property as `type: string`, that
string is just a value; it does NOT auto-resolve through MQL. For
fields whose values are Stuff references, declare them as
`type: object` / `type: objects` (separate fields, not nested
inside a struct).

A separate `context.payload` sidecar channel for non-field metadata
(editor cursor, draft id, binary uploads) was considered and
deferred — the structured-fields path covers every v1 use case and
the retrofit when one shows up is mechanical (add the field on
`CommandContext`, opt controllers in).

### `required:` — when the matcher demands input

Defaults to `false`. `required: true` makes "no input AND no
`default:`" a shape error. With a `default:`, the matcher uses the
default and never raises the error.

`greedy: true` implies `required: true` unless explicitly overridden.

⚠⚠ **"Unless explicitly overridden" was not true until 2026-09-24.**
`validateArgOrdering` counted `greedy: true` as required
*unconditionally*, contradicting the sentence above it and the sibling
ordering rule — so a view declaring a greedy arg that says
`required: false` **failed to LOAD at boot**, and a view that fails to
load fails **closed and silent**: the verb is simply absent. It cost the
three perception views (`measure`, `analyze`, `readings`) at once. The
line reads `def.required === true || (def.greedy === true &&
def.required !== false)` now.

⚠⚠ **And a required arg with no `default:` puts the BINDER in front of
your controller's refusal.** `assay` shipped `samples` as
`required: true`, so the bare verb answered *"That doesn't match any
known command shape"* — the parser, about the word — while the
controller's own *"Assay what? A sample is a piece you took and noted"*
was unreachable from the moment it was written. If the controller has a
sentence for the empty case, the binder must be able to reach it. See
[antipatterns.md § A required arg with no default](../antipatterns.md).

### `greedy:` — slurp the remainder — PROSE only

`greedy: true` consumes everything from the field's first token to
end-of-input verbatim — whitespace runs, escapes, single-quote
literals all preserved. It is for **prose**: chat verbs (`say`, `dm`),
`press post`, a forum body, `def`, and scope-shaped verbs (`focus`).

⛔ **No greedy object args (controller-liquidity D3).** An `object` /
`objects` slot takes ONE word, and a name with a space in it is quoted
(`buy "dog loaf"`). `lint:greedy-object` ratchets the greedy object args
down (133 at W0) to zero, after which the schema refuses one. ⚠ This
REVERSES the rule this section used to state — *"every object arg a
player may put an article in front of needs `greedy`"* — and the binder
now does that job itself, below.

⚠ A binder defect lived beside the old rule: the greedy branch `return`ed
when the positional list ran out instead of `continue`ing, so **any
greedy arg that was not last silently lost its default**. `measure light`
simply had no instrument.

When a *later* field declares `prepositions:`, the greedy field
**stops at the boundary**: `press post Some headline --as …` slices at
the option, and a greedy body stops at a later field's preposition. See
[Multi-positional verbs](#multi-positional-verbs) below.

⭐ **A preposition that opens only `number` fields ends the span only when a
number follows it** (the paper build, 2026-11-05). `read notebook page 3`
binds `notebook` and page 3, while `read torn-out page` binds the whole
name, because "page" is a word in names too
(`collectNumericOnlyPrepositions` in `CommandLogic`).

### ⭐⭐⭐ Names with a space in them — one word binds bare, a phrase is quoted, prose is greedy

A good's name is often a **phrase** (`dog loaf`, `orange seed`, `mana
cell`). The ladder this section used to carry — make the field greedy,
bound it with a preposition, change the syntax so a preposition applies,
and quote only as a last resort — collapsed in controller-liquidity W1 to
three sentences:

1. **One word binds bare.** An object slot takes one token: `buy loaf`,
   `get apple`.
2. **A phrase is quoted.** `buy "dog loaf"`, `get "latex cup" from kiln`.
   Quoting is the tokenizer's (`command-parsing.md` § quoting) and a
   non-greedy positional binds the token's unquoted value.
3. **Prose is greedy.** Only a `string` field that is the rest of the
   line.

Two binder rules make rule 1 livable, both for a **non-greedy object
positional**:

- ⭐ **The article fold.** A leading unquoted `the` / `a` / `an` / `some`
  with a word after it folds away before the slot binds — `eat the apple`,
  `throw the rock`, `put the apple in the box`. (Before W1 the slot bound
  the literal `the` and the line died as *"too many arguments"*: the
  ARTICLE DEFECT, which `greedy` used to paper over.)
- ⭐ **The quote hint.** A line with words left over is retried with each
  run of two or more words joined into one quoted name; when one join
  binds an object slot to it, and no other view of the word claims the
  line, the player is told exactly that:
  *too many words — quote a name with a space in it: buy "dog loaf"*.
  The fitted line rides the note as `suggestion` and the shell prints it
  as a `mudcmd:` link — the player taps the line that would have run.
  A slot word (`with`, `from`, `at`), an article or a count is never
  inside the quotes (`paint cottage with "ochre paint"`, `get 1 "mooring
  line"`); two names in one line are both quoted (`fit the "oak haft" to
  the "old pick"`); and a missing preposition that word two took says
  it too (`put "mooring line" on bitts`). In a list slot the comma and the *and*
  stay outside the quotes (`with ham, "black olives" and "feta cheese"`).
- ⭐ **The determiner fold** (W5). A leading count, measure, `all` or
  ordinal stays with the name MQL reads: `get 1 gin`, `look 2nd
  greywater`, `pour 2 cups water into the pot`, `get all coins`, `get 1
  "mooring line"`. The *of* of a measure (`2 cups of water`) is dropped before
  the query, which has no use for it. A brain's `get 1 ${kw}` reads as it always did.

⭐ **No greedy object, anywhere (W5).** `command.schema.json` refuses
`greedy: true` on any arg that is not `type: string`, and
`lint:greedy-object` holds the census at zero. A `string` slot that names
a GOOD the next object offers (`buy <thing> from <counter>`, `shelf
reclaim <thing>`, `order <cocktail>`) is a name too: it is non-greedy and
takes the article fold. Every slot after a name behind a preposition is
`prepositionRequired: true`, so word two of an unquoted name is LEFT OVER
(and the hint fires) instead of being taken for the next slot. A line a
brain or a controller builds from a keyword names it through
`CommandLineApi.word(kw)`, which quotes a name with a space in it.

`lint:reachability` arm G keeps its **phrase shape** ratchet (a `string`
positional followed by an optional defaulted `object` that is NOT
`prepositionRequired`); its article-shape
ratchet (`ARTICLE_SHAPE_CEILING`) was retired with the rule it enforced.

#### Quoting and greedy, together

A greedy field builds its text from a substring of the **original
source**, so interior whitespace and escapes survive — which is what
makes rung 2 work. The consequence is that a quoted token's quote marks
are part of that source, so until the reachability sweep a greedy field
fed `"dog loaf"` bound the quotes along with it. The rule now:

- **a BOUNDED greedy field** (rung 1 — one the grammar stops with a later
  field's `prepositions:`) fed exactly **one quoted token** → the unquoted
  value. That field holds a NAME to be matched, and a player who quotes it
  is using quoting for precisely what it is for: *treat this phrase as one
  argument.*
- ⭐ **an `object` / `objects` greedy field, bounded OR trailing** → the
  unquoted value too. It is a name by its TYPE: its value goes to MQL,
  which has no use for a quote mark and refused one (*"unexpected
  character '\"' at position 0"*). Found by the rubber build's browser
  drive (2026-10-18): `buy "rubber boots"` worked and the next
  `get "latex cup"` / `look "rubber boots"` answered with a parser error,
  because `get` and `look` are trailing greedy object fields.
- **a TRAILING greedy STRING field** (rung 2 — the rest of the line:
  `say`, `dm`, `press post`) → the source slice, **verbatim, quotes and
  all.** That is free text and the quotes are content: if you say *she
  said "no"* you want them in your speech.
- **several tokens**, either way → the source slice. An interior quote in
  a phrase is part of what was written.

⚠⚠ The first cut of this rule unquoted a lone quoted token on ANY greedy
field, and the full suite caught it on `say` —
`command-assembly.test.ts > keeps quotes literal inside the greedy slice`
had pinned the behaviour, correctly, and `collectLaterPrepositions` is
what tells the two rungs apart. ⭐ The test is whether the grammar CAN
bound the field, never whether the player used the boundary.

#### ⚠ A positional's `description:` is DEAD SURFACE today

Salvaged out of the reachability plan at its retirement (2026-10-09) —
deferred design does not live in a plan.

`getHelpText()` renders **option** descriptions only, so a
`description:` written on a positional arg is authored text nobody ever
reads. ⭐ Worth knowing in both directions: an author adding one is
wasting their effort, and a build that makes it render would make a
quantity of already-written prose appear at once, so it should expect to
proofread rather than to ship silence. Until then, a positional's
meaning has to live in the view's `help:` block, which is where every
shipped view in fact puts it.

### `default:` — fill-in when the player typed nothing

A string the matcher uses when the player provides no input for the
field. The default flows through the same shell variable interpolation
(`ShellApi.expandVariables`) as player-typed text — so
`default: "$focus"` resolves to the giver's current focus at bind
time.

`required: true` + `default:` is allowed: the default replaces the
missing input. The "missing required arg" error only fires when the
field is required AND has no default AND the player typed nothing.

**The default is parsed as if the player had typed it.** After
`$variable` expansion, the substituted string runs through the field's
normal validators / MQL resolution / type coercion pipeline. The
controller never knows whether the populated field came from a typed
arg or from `default:` — uniform call surface.

⭐ **One fact rides the result** (size and carrying D-W10-7): an
`objects` slot bound from its `default:` carries `defaulted: true` on its
`MqlManyResult` (the `ordinal` precedent). `canReach` passes a defaulted
list whole — the author's pool is not the player's word — and the
controller narrows it (`PerceptionApi.reachableAmong`), so a packed spare
in `reachable:[mixin.ToolMixin]` never refuses `measure`.

⭐ **The same fact rides a single result** (naming overhaul): an `object`
slot bound from its `default:` carries `defaulted: true` on its
`MqlOneResult`. A controller that must know whether the player NAMED the
thing asks the result; it never reads the typed text to guess (`buy` once
sniffed `counter.raw` for exactly this, and `lint:controller-resolution`
holds `.raw` re-reads at zero).

If `default:` resolution fails (MQL no-match, validator veto, etc.),
the field's standard failure surface fires; the framework does NOT
silently treat a failed default as "no input." Authors who need
"fall back to slot-less behavior on no-input" write that branch in
the controller, not via `default:`.

Embodiment verbs use this pathway: `sit` declares `default: "ground"`
so `sit` (no arg) becomes `sit ground` after substitution, which
MQL resolves to the Location's floor Adornment via the Detail-keyword
pathway (see [slot.md](./slot.md) on detail-targeted slot resolution).
In a void Location with no floor, MQL no-match surfaces "you can't
sit on the ground here" — the standard failure mode, no controller
branch needed.

### `scope:` — where MQL searches

Only meaningful for `type: object` / `type: objects`.

Accepts `string | string[]`. The runtime always sees an array (a bare
string is normalised to a singleton). Each entry runs through
`ShellApi.expandVariables`, then the dispatcher tries them in order.

⭐⭐ **The best keyword TIER wins, across tries; a tie goes to the earlier
try** (controllers-are-io D21, one-resolution § 3 row 11 —
`CommandLogic.walkScopes`). Every try is asked (stopping early only at the
top tier, which nothing later can beat), and each kept match carries its
tier (`MqlMany.tiers`: a keyword IS the phrase · every word a whole word of
one · every word begins one · a partial). So a whole-name hit in a later
try beats a word that merely begins some name in the focus, and when two
tries answer equally the earlier one is meant — which is what drill-first
means. Until W2 the first try with any admissible match won at any tier.

Patterns:

```yaml
scope: "~inventory"          # surgical — drop, don't drill
scope: "~peers"              # surgical — get, don't pick up the room
scope: "~reachable"          # in-hand act — person first: eat, drop, wield, give
scope: ["~here", "~peers", "~person"]   # WORLD act — room first: cut, dig, fell, paint
scope: ["$focus", "~reachable"]  # drill-first-then-broad — look, examine
scope: ["~peers", "~contacts"]   # a PERSON — in the room, else anyone you keep: dm, contacts add
scope: ["~reachable:[class.CharterBook]:~ships"]   # through a HOLDER — the ships a book in reach keeps
```

⭐ **Every entry is a relation** (naming overhaul B3): `~here`, `~peers`,
`~reachable`, … are the asker's built-in relations, and a holder's own
sets are reached through it (`thing:~name` — a contact list, a party, a
book's ships). The `online` seed is gone — a verb that wants "a player
not in the room" says whose: `~contacts` (everyone you keep), a list,
`@<id>`. The full table is [mql.md](./mql.md) § Relations.

⭐ **The scope list's ORDER is the dial for where a verb looks first** —
no new seed, no flag. `reachable` is person-first (on a tie your own
gear beats the floor's), which is right for an act on what you hold. A
**world act** — a verb whose target is, in the common case, underfoot or
standing (a fixture, the ground, a plant, a block, a floor, a counter, a
furnace) — declares `["here", "peers", "person"]` (with `$focus` first
when it drills), so `cut ice` standing over a block cuts the block
underfoot while a smaller one is carried. The audit of every
`reachable` arg, with its verdict, is
[controllers-are-io-slate.md § Scope-order audit (W2)](../slates/tech-debt/controllers-are-io-slate.md).

When `scope:` is omitted, the dispatcher defaults to `['$focus']` —
the drill chain IS the scope. The resolver's empty-scope fallback to
`reachable` stays as a safety net for when the focus chain stops
resolving (typically after the player walks into a different room).

**Caveat — room-anchored args need the explicit chain.** The empty-scope
fallback fires only when `$focus` *itself* fails to resolve, **not** when
it resolves to an object whose scope simply doesn't contain the target.
So a verb whose target is a room-level thing (a direction, an exit) must
**not** rely on the bare `['$focus']` default: after `look <object>`,
`$focus` resolves to that object, and a bare-default `go north` searches
"north" inside it, finds no exit, and fails with "you can't walk that
way." The movement verbs (`go`/`walk`/`climb`/`swim`/`fly`/`ride`/
`drive`, joining `mount`) therefore scope to WAYS — `go.yaml` declares
`scope: ["me:e:exits", "reachable:[class.ExitableVessel]"]` (harbors
review 3; the seven locomotion views share it) — so a direction word can
only mean a way and a focused object never swallows it. (They declared
`["$focus", "reachable"]` before that; the drill-first form is still
right for inspection verbs.)

Verbs that should **ignore drill entirely** declare a non-`$focus`
fragment (`scope: 'inventory'` for `drop`, `scope: 'peers'` for
`get`). Inspection-shaped verbs (`look`, `read`) declare
the drill-first-then-broad form.

There's no implicit "player focus tries first" rule. The YAML is
authoritative — the help system can read `scope:` to tell players
which commands respect drill and which don't.

### `cardinality:` / `onExcess:` / `onShortage:` — match-count policy

Three optional knobs on `object` / `objects` fields that route
MQL resolution through the cardinality matrix.

#### `cardinality` (objects only)

```yaml
fields:
  swords:
    type: objects
    cardinality:
      min: 1        # default: 0
      max: 3        # default: Infinity
      # OR sugar: exactly: 3 (sets min == max == 3)
```

`object` fields have implicit `{ exactly: 1 }`; declaring
`cardinality` on `object` throws at YAML load.

#### `onExcess` — when there are more matches than allowed

| Field type | Default | Valid values |
|---|---|---|
| `object` | `top` | `top`, `prompt`, `error` |
| `objects` | `take-all` (when `max` unset) | `take-all`, `prompt`, `truncate`, `error` |

Semantics:

- `top` (object) — pick the highest-scored match. Current pre-
  cardinality behavior.
- `take-all` (objects) — execute with everything resolved.
- `truncate` (objects) — silently take the top `max` matches.
- `error` — emit `controller-rejected { reason: 'ambiguous' }` or
  `'too-many'` and abort dispatch.
- `prompt` — push `PromptApi.mqlObject` (object) or `mqlMany`
  (objects, with bounds from the cardinality spec) and await the
  player's pick. The dispatcher (`CommandApi.applyCardinalityPolicy`,
  via `resolveModel`) awaits the prompt before the controller runs
  — the controller sees the resolved Stuff(s) as if the player had
  typed them precisely.
  When the context has no Interactive attached (NPC / scripted
  dispatch), the policy degrades to `controller-rejected
  { reason: 'ambiguous' | 'too-many' }` — there's nobody to ask.
  Player cancellation propagates as `PromptCancelledError`; the
  dispatcher emits `controller-rejected { reason: 'cancelled' |
  'host-disconnected' }`.

#### ⭐⭐ Who decides how many — a prompt asks only about a NAME (maritime revision 2)

A prompt is INTERACTIVE: it exists to resolve an ambiguity. A display
is passive. They are different jobs, and the binder keeps them apart by
asking HOW the query asked, which rides on the MQL result
(`MqlMany.isSet`, `MqlMany.quantity`) — never a side function on
`MqlApi`:

| the query | example | what happens |
|---|---|---|
| a NAME, more than the slot takes, no quantity | `look brass` (two match) | the view's `onExcess` — `prompt` asks *which?* |
| a SET named on purpose | `look horizon` (a one-thing slot), `query horizon` | never asked; in a slot that takes it, taken whole; past `max` (or in a one-thing slot) refused in words (`too-many`), pointed at `query <what you typed>` |
| the player's own how-many | `query all brass`, `get 3 coins` | never asked; it overrides the view's default, and a count on a one-thing slot stays units off the top stack, as before |
| an ordinal | `look 2nd brass` | already narrowed to one by the resolver |

⛔ **There is no `cardinality.named`** (maritime revision 2′). It existed
for one revision to let a plural `look` tell an ambiguous name from a set
it was asked for — the engine guessing which of two jobs one verb was
doing. The fix was to give the jobs two verbs: `look` takes one thing,
`query` lists a set.

#### `onShortage` — when there are fewer matches than required

v1 only value: `error`. Emits `controller-rejected { reason:
'insufficient' }`. (Re-prompting the player to widen their MQL
query is deferred per the requirements doc non-goals.)

#### Backward compat

Every shipped command continues to parse and dispatch unchanged.
Defaults preserve current behavior — `type: object` with no knobs
acts the same as before (top-match wins); `type: objects` with no
knobs takes everything.

See [prompt.md § Cardinality vocabulary](./prompt.md#cardinality-vocabulary)
for the substrate side; [command-routing.md](./command-routing.md)
for the dispatcher's decision matrix.

### `updates_focus:` — focus management policy

Three modes:

| Mode | Effect |
|---|---|
| `extend` | Append the input to the giver's focus with `:` (with same-anchor compaction). Drill-additive default for inspection verbs. |
| `replace` | Set focus to the input wholesale. For navigation/anchoring verbs that should reset the trail. |
| `none` (default) | Focus unchanged. Most commands (`get`, `drop`, `say`) leave focus alone. |

Pronoun substitution applies in all extending paths: when the input
is a dynamic pronoun (`it`/`him`/`her`/`them`/`$$`), the stored
fragment from pronoun memory replaces the literal pronoun string
before focus updates, so the trail tracks the actual referent rather
than the unstable pronoun.

Empty resolutions never touch focus regardless of mode.

⭐⭐ **A DISAMBIGUATED pick anchors on the THING, never on the word.**
The focus is an MQL fragment and `$focus` **re-resolves** it on every
later command that defaults to it (`look` declares `default: "$focus"`).
So storing the keyword the player typed, after they were asked to choose
between eleven things that matched it, stores the ambiguity: the next
bare `look` finds eleven again and asks again, forever. When the
candidate list held more than one, the binder anchors focus on
`#<stuffId>` — a viewer-free MQL seed that resolves to exactly what was
picked and still chains (`#abc:label`) for drilling. An UNambiguous
match keeps the player's own word: it names one thing, and it is what
`focus` shows them.

⚠ It reads back as the thing, not the id — `buildPromptContext`
resolves a bare id anchor to its presentation, so the shell prompt says
`the house tablet>` and not `#wtYvAoxeDjtrMJku8NThs>`.

⚠⚠ And the failure mode was worse than a loop: **a command sent while a
prompt is open produces no response at all**, so from the seat the
session did not loop, it went silent. See
[prompt.md](./prompt.md).

Only meaningful when the giver is `Focused` (Avatars composing
`Shell`). NPCs without `FocusedMixin` ignore the field.

### `prepositions:` — leading boundary markers

A list of lowercased English prepositions the matcher consumes as a
**leading** marker for the field. Typing `look at flower` consumes
`at` and binds `target = "flower"`; typing `look flower` binds
`target = "flower"` directly. The consumed preposition lands in
`ctx.prep[fieldName]` for the controller to read.

For multi-positional verbs, *later* fields' declared prepositions
also serve as **termination boundaries** for an earlier greedy field.
That's how `give the red flower to bob` knows to stop the greedy
`gift` at `to`.

Prepositions are optional by default — declaring `prepositions: [to]`
means "consume `to` if it appears here," not "require `to`."

### ⭐ `prepositionRequired:` — the slot binds only behind its preposition

```yaml
args:
  - name: item
    type: object
    required: true
  - name: recipient
    type: object
    required: true
    prepositions: [to]
    prepositionRequired: true
```

`prepositionRequired: true` makes the preposition part of the SHAPE
(controllers-are-io D17): the slot binds only when one of its
`prepositions:` is present. Absent, a required slot is a **shape error
naming the preposition** (*"missing 'to' before recipient"*), so the
chain tries the next view of the verb; an optional one takes its
`default:` (or stays unbound).
It is what makes two views of one word provably disjoint — `throw ball
to ann` cannot bind `throw-at`, and `throw ball at ann` cannot bind
`throw-to`. A load-time error without `prepositions:`. The usage line
shows it bare: `throw <item> to <recipient>` (`[to <recipient>]` when
optional).

⭐ **Slots that bind only behind their preposition bind in the order typed**, not
the order declared: `cook stew on range with olives using skillet`, and every
other way round. So a run of optional phrases at the end of a view should all be
`prepositionRequired`; one that is not still waits its turn.

⭐ `throw` is the case it was written for. `throw.yaml`, `throw-to.yaml` and
`throw-at.yaml` are three views of one word and three controllers, because a pitch,
a catch and an attack are three acts: the word is shared, and the shapes prove
which act a line means. `lint:verb-collisions` compares positional ranges and then
the required prepositions, so no list adjudicates them.

### ⭐ When every shape fails — the usage line

When no view of the verb fits the line (every `assemble` a shape
error), the dispatcher's `shape-fall-through` note carries **every
matching view's `getUsage()`** joined ` · ` — *"throw <item> · throw
<item> to <person> · throw <item> at <target>"* — which is the player's
error for a malformed line. Write `name:`s that read well there.

### `validators:` — per-field gates

A list of validator path specs. Path conventions:

- `/X` → `<src>/mud/X.ts` (mud-rooted absolute).
- `./X` / `../X` → relative to the YAML file's directory.

Bare names and package specifiers are rejected. The path tells you
exactly where the validator lives — there's no registry, no implicit
search paths.

#### ⭐ `requires:` — every object field states what it accepts

> **Every `type: object` / `type: objects` field declares
> `requires:`.** CI-gated by `pnpm lint:arg-kinds --lint`.

```yaml
args:
  - name: target
    type: object
    requires: SealableMixin                     # must compose it
  - name: item
    requires: [VisibleMixin, ContainableMixin]  # a list is AND
  - name: fuel
    requires: CombustibleMixin|BurnerMixin     # `|` inside an entry is OR
  - name: victim
    requires: class:Agent                       # the closed class escape (Agent, JobBoard)
  - name: thing
    requires: any                               # deliberately unconstrained
```

The name is a **mixin** — from the `Mixins` registry in `lib/mixin.ts`,
**or one a capability pack declares**. The framework synthesises the
check at spec-load and prepends it to the slot's validator chain; the
refusal sentence comes from `MixinRefusals` in the same file, where `{}`
stands for the target's presentation.

A capability two verbs ask different things of (`timer` and `alarm` both want a
`RemindingMixin`) has a sentence for each, by the verb. When a thing has the
mixin and still not what the verb wants of it, a validator on the slot says the
same sentence (`countsDown`, `hasAnAlarm`).

⭐⭐ **A pack may name its own mixin** (2026-09-14). It could not until
then: the validator checked `Object.values(Mixins)`, a kernel const a
pack cannot edit, so `trade-haulage` shipped `ShipmentDeskMixin`,
composed it, matched it from MQL — and had to hunt for the desk with a
hand-rolled `resolveOne` in its controller, because the declaration it
wanted would not load. The namespace is federated now: `PackApi`
registers every `_mixinName` under a discovered pack's `src/`, and the
pack's own `static _mixinRefusal` carries the phrase (it cannot edit
`MixinRefusals` either). `pnpm lint:mixin-names` holds the one flat
namespace collision-free.

⚠⚠ **If you name a mixin with no phrase, the build fails and tells you
the line to add.** `MixinRefusals` is partial — most mixins are never
required by a spec — so nothing in the type system catches "constraint
added, words not". `lint:arg-kinds --lint` does, for a pack's mixin as
well as the kernel's. At runtime a missing phrase would degrade to a
generic sentence rather than break the verb; at build it is refused,
because a `requires:` is a refusal players hit, and one they cannot act
on is a dead end.

This exists because the affordance resolver offers a verb whenever its
operand binds and its field validators pass. A verb whose real refusal
lives in its **controller** therefore advertises itself against targets
it cannot act on — and the client cannot filter that out, because it is
forbidden from re-deriving semantics. A wrong figure on the wire is a
wrong figure on screen.

##### ⭐⭐ `onFiltered:` — what to do about a match you discarded

`requires:` decides **what a slot accepts**. `onFiltered:` decides
**whether the engine says anything when it throws something away.**

```yaml
  - name: target
    type: object
    requires: SealableMixin
    onFiltered: warn        # take (default) · warn · error
```

⭐ **The defect this closed was an asymmetry, not the scope walk.** Two
questions arise at exactly the same moment, when a player's word matches
more than one thing:

| axis | question | mechanism |
|---|---|---|
| **count** | how many matched? | `cardinality` / `onExcess` — declared, configurable, honest |
| **kind** | how many are the right KIND? | `requires:` + **`onFiltered:`** |

Before this, an author could say *"two matched — ask which"* and could
**not** say *"two matched and I discarded one — say so"*. `open box` in a
room holding a chest and a painting has always opened the chest and never
mentioned the painting — which is exactly how a player fails to learn
that `second box` exists.

- `take` — **the default**, and exactly today's behaviour. Declaring the
  policy changes nothing until an author asks it to; 183 slots declare
  `requires:` and none of them asked for a new voice.
- `warn` — bind the admissible one AND emit a `candidates-filtered` note
  naming what was dropped.
- `error` — refuse, with the same note.

⛔ **There is no `prompt`, deliberately**, though `onExcess` has one.
Prompting between a targetable and a non-targetable candidate asks the
player to choose something that will then be refused. The count axis can
prompt because every candidate there is a legal answer.

⚠ **`onFiltered` without a `requires:` is refused at load** — including
against `requires: any`. Nothing would ever be discarded, so the policy
could never fire, and an author would reasonably believe they had asked
for something.

⚠⚠ **The scope chain is untouched, and that is deliberate.** The chain
does two jobs: it ORDERS by preference (`$focus` first — look at what I
am attending to) and it FILTERS by kind. Only the second was ever the
complaint. Collapsing the chain into one pool — the first design
considered — would have made the focused object just another candidate:
a silent regression exactly where a player would most notice. So the
ordering stays and the DISCARD became counted and declared.

##### The three axes — `requires:` is only the first

| Axis | Constrains | Where it lives |
|---|---|---|
| **kind** | what the target **is** | `requires:` on the slot |
| **relation** | the viewer's **relationship** to it | a validator (`canReach`, `mustBeInInventory`, `mustBeHeld`) |
| **state** | its **current condition** — already open, unlit, uncharged | the **controller**, permanently |

A slot may declare `requires:` **and** carry validators — that is the
normal shape when a condition goes beyond composition. `eat` declares
`VisibleMixin` and keeps `mustBeEdible`, which asks a question
composition cannot answer: the target's bulk **Material** must declare
`edibility`. `drink` is the same shape with `mustHaveBulkSlot` — a
thing can compose `BulkableMixin` and still expose no slot, so the
refusal is `BulkableApi.slotFor(x) === null`, not the mixin.

⚠ The **state** axis is deliberately excluded. A thing unlit now is
ignitable a second later; freezing that into a greyed-out menu row
would be wrong within the second. State refusals belong to the
controller where they can change.

⚠ Composition, not **activation**. The check is `MixinApi.hasMixin`, so
a capability that must be *active* (augment-conferred) keeps a
validator.

##### ⚠⚠ A validator may only state a refusal the controller makes

Where a validator survives, it and the controller must share **one
predicate** — the validator is *extracted* from the controller's guard,
and the controller then uses it. A restatement in different words is a
second source of truth whose drift is invisible: the menu says yes, the
verb says no.

⚠ **A wrong declaration is worse than a missing one.** Over-reporting
offers a verb that then declines with a reason; **under-reporting hides
a verb that would have worked**, and the player cannot discover it.

##### ⭐ `requires: [affords]` — the candidate offers this verb (controllers-are-io D8d)

One word is not a mixin: `affords` admits a candidate that itself contributes
this view, by its class or an ACTIVE mixin, in any bucket (the scope decides
reach). It is an AND-term, opted into per slot; `affords|XMixin` throws at
spec-load. Use it for a single-host verb with no protocol to name (`wind`,
`adjust`, `blow`). ⛔ Never on a tool verb's target: the strainer affords
`strain`, and you strain the drink. A refusal reads *You can't wind the rock.*
The verb-by-verb record:
[controllers-are-io-slate.md](../slates/tech-debt/controllers-are-io-slate.md).

##### `requires: any` — declared, not omitted

Genuinely unconstrained slots declare it **at the site**, the way
`@hook` does, rather than sitting in a central exemption list. A
missing `requires:` is an error, never silently the same thing — which
is exactly what the predecessor `targetKind: any` marker could not
manage, since an unfalsifiable promise is indistinguishable from a
correct one. (Three of its fifty uses were wrong.)

Legitimate uses: wizard verbs (`destruct`, `goto`, `eval --on`), MQL
selectors (`--mql` on the shell verbs), perception verbs that branch on
mixins to enrich output but refuse nothing by kind, and slots whose
refusal belongs to something else entirely (`cast`'s target is decided
by the **spell**).

⚠ Never declare `any` on a field whose controller **does** refuse by
kind. If the controller refuses on a *class*, that is usually a sign
the capability wants extracting into a mixin — `PlantableMixin` is the
worked example, taken out of `instanceof Seed` when the menu started
offering `plant` on a rock.

#### Why validators are mandatory on object-acting verbs

**`scope:` is a search hint, not a security gate.** The MQL grammar
lets a player address any Stuff in the world from any starting
seed: `drop online:bob:i:sword` resolves to bob's sword regardless
of `scope: "inventory"`, because the scope is only the default
search anchor for keyword resolution, not a constraint on the final
result. Permission tiers (admin / authoring / public) gate
*operators*, not result sets — even after tiering, an admin player's
query can land on a Stuff that the verb has no business acting on.

That makes validators load-bearing for any verb that mutates world
state through a `type: object` / `type: objects` field. The pattern
is:

```
scope:    where MQL looks first (hint, with fallback chain)
validator: what the controller is allowed to act on (gate)
```

A `drop` controller without `mustBeInInventory` will silently fail
to drop foreign Stuffs (catching the bug at `ContainmentApi.move`
time), but the player gets a confusing "nothing dropped" instead of
the right "you don't have that." A `get` controller without
`mustBeInLocation` is structurally similar. The validator is what
turns "MQL pretended to find this" into "and you can actually act
on it."

#### Built-in validators

Live under `mud/lib/command/validators/`:

| Validator | Checks | Use on |
|---|---|---|
| `mustBeContainable` | every bound Stuff composes `ContainableMixin` | `get`, `drop`, `give` (any verb that calls `ContainmentApi.move`) |
| `mustBeInInventory` | every bound Stuff is in the giver's inventory | `drop`, `give` (the gift) |
| `mustBeInLocation` | every bound Stuff is in the giver's location's contents | `get` (excludes inventory items by design — you can't pick up what you already carry) |
| `canReach` | every bound Stuff is in inventory, location contents, one of the location's exits, or a door attached to one | `open`, `close`, `go`, any verb that interacts with the immediate environment |
| `requiresAnimate` | giver passes `SpeciesApi.isAnimate` (verb-level — declared under `validators:` at the top of the YAML, not on a specific field) | `eat`, `drink`, future combat / vocal verbs |
| `requiresAvatar` | giver is an Avatar (player character) | `player` / `me` |
| `requiresEnvironment` | giver composes `EnvironmentMixin` (has settings / var storage) | `settings`, `var` |
| `requiresAlias` | giver composes `AliasMixin` (has alias store) | `alias` |
| `requiresHasInteractive` | giver composes `HasInteractiveMixin` (has active connections to act on) | `prompt` |
| `mustBeNumber` | binding is a finite number | numeric primitive fields |
| `notEmpty` | binding is non-null, non-empty (string / array) | string / multi fields where blank is a category error |

The `requires*` family is verb-level — declared under
`validators:` at the top of the YAML, not on a specific field.
They run before MQL resolution and short-circuit the dispatch with
a `validator-failed` note when the giver doesn't compose the
required surface. Reaching for one is preferable to inline mixin
checks in controllers (see the
[command-routing § Stage 4](./command-routing.md#stage-4--resolution--validation)
note on framework-vs-controller responsibilities).

##### Subcommand-level validators

The same `requires*` (command-shaped) validators may also be
declared on a **single subcommand** — a `validators:` list under
`subcommands.<name>:`. They fire after the verb-level validators
and before field validators, **only when that subcommand is
invoked**, with `context.commandGiver` populated. This is the tool
for a verb whose subcommands have different authority: gate one
subcommand without blocking the verb's other (e.g. public) ones —
a verb-level validator would gate them all.

```yaml
subcommands:
  post:                         # publishers only
    validators:
      - /lib/command/validators/requiresPublisher
    args: [ ... ]
  list:                         # public — no validators
    description: "..."
```

`press post`/`edit`/`retract` are the consumers today (a publisher-gated
act under a verb whose bare reading is public). `office assign`/`vacate`
was the first, until the archive build moved who-may-seat into the
Compact and deleted `requiresFoundingAuthority`. A failing
subcommand validator emits a `validator-failed` note labelled
`subcommand:<name>` and the controller is never cloned.

`mustBeVisible` was removed from the look/inspection verbs — see
[command-routing.md § Stage 4 — Resolution + validation](./command-routing.md#stage-4--resolution--validation)
for why (the gate broke `look` against non-`Visible` locations
like the void; the discrimination moved into the controller). The
validator itself is still live and used by the containment/posture
verbs (`get`, `put`, `give`, `sit`, `stand`, `kneel`, `lie`,
`mount`).

For object-acting verbs, the convention is to layer:

- **Type/shape**: `mustBeContainable` (or another mixin-shape check).
- **Reach**: `mustBeInInventory` / `mustBeInLocation` / `canReach`,
  whichever matches the verb's domain.

So `drop.yaml` declares both `mustBeContainable` (you can't drop a
non-Containable) AND `mustBeInInventory` (and you can't drop what
you don't have).

#### Writing a new validator

A validator is a default-exported `FieldValidator` function. For
object-acting fields, use `MqlApi.extractStuffs(value)` to unwrap
the binding into a flat `Stuff[]` — that handles the
`MqlOneResult` / `MqlManyResult` wrappers and the legacy bare-Stuff
form uniformly:

```ts
import type { Stuff } from '../../stuff/Stuff';
import type { FieldValidator } from '../../../api/command';
import { MqlApi } from '../../../api/mql';

const validator: FieldValidator = (value, field, context) => {
  const stuffs = MqlApi.extractStuffs(value);
  if (stuffs === null) return `${field} must be an object`;
  if (stuffs.length === 0) return undefined;  // empty MQL → controller decides
  for (const stuff of stuffs) {
    if (/* per-Stuff check fails */) {
      return `you can't <verb> <thing>`;
    }
  }
  return undefined;
};

export default validator;
```

Three rules:

1. **Empty results pass through.** When `stuffs.length === 0` (no
   MQL match), let the controller produce its own user-facing
   "you don't see X here" message. Validators that fail on empty
   pre-empt that.
2. **Per-Stuff iteration for plural fields.** A `type: objects`
   binding can contain multiple Stuffs; the validator should fail
   on the first that doesn't pass and surface a message naming
   that Stuff.
3. **Wrapper read-through.** Validators that need `via` (e.g.,
   `canReach` on the door-via-direction case) can read it off the
   `value` object directly — `value.via?.exit`, `value.via?.detailPath`.
   `extractStuffs` doesn't unwrap via.

Returning a string fails the command with that summary. Returning
`undefined` passes. The first validator to fail wins; remaining
validators don't run.

## Subcommands (`subcommands:`)

A subcommanded verb dispatches on a second word. Top-level `args:` is
forbidden when `subcommands:` is set **unless `fallthrough: true`**;
each subcommand can declare its own `args:` and `options:`:

> ⭐ **A stanza on a shipped view is how you avoid minting a verb.**
> Two shipped instances now: the metal chain's `measure strike` / `dip`
> (whose controllers live in a *pack* while the view is the platform's),
> and textiles' `outfit wear <name>` / `outfit list`, which put a whole
> wardrobe affordance on an existing dressing view and added **zero**
> verbs. The second one is the pattern to copy when a feature wants a
> noun-shaped operation on a verb that already exists: reach for
> `subcommands:` + `fallthrough: true` before reaching for a word.



```yaml
verbs: [player]
category: author
description: "Manage your player character settings"
subcommands:                 # ⭐ one controller per subcommand (D9; controller-liquidity W7a)
  name:
    controller: /platform/idea/cmd/author/player/PlayerNameController
    description: "Set your character name"
    args:
      - name: name
        type: string
        required: true
      - name: surname
        type: string
        required: false
  pronouns:
    controller: /platform/idea/cmd/author/player/PlayerPronounsController
    description: "Set your pronouns"
    args:
      - name: pronouns
        type: string
        required: true
  show:
    controller: /platform/idea/cmd/author/player/PlayerShowController
    description: "Show your current player settings"
```

The matcher stamps `model.subcommand` with the chosen subcommand name
(constant: `SUBCOMMAND_FIELD = 'subcommand'` in
`api/command.ts`). YAMLs with `subcommands:` cannot declare a field
or option named `subcommand` — caught at load time.

A subcommanded verb invoked without a subcommand runs the view's
top-level `controller:` (the bare form — `contacts` lists), with
`model.subcommand === undefined`. ⭐ Each subcommand names its own
`controller:` (a shared `*ControllerBase.ts` holds what they share); a
controller that reads `model.subcommand` to pick an act is counted by
`lint:multi-act`, whose ceiling is a hard **0** for the `subcommand` arm
(controller-liquidity W7, W14).

### Unknown subcommand — framework-side rejection

A subcommand name the YAML didn't declare is **not** the
controller's problem. `CommandApi.assemble` detects the unknown
name and returns `error: 'unknown-subcommand'` (alongside the
existing `shape` / `bind` error kinds), carrying the typed name
and the list of valid subcommand names. The dispatcher
(`CommandGiver._runChain`) treats this as chain-stopping and
emits a `command-rejected { reason: 'unknown-subcommand', detail:
"unknown subcommand 'foo'; valid: bar, baz" }` note on the outer
context before any controller is cloned. Controllers therefore
don't need (and shouldn't ship) a fallback for it — that path is
dead, and the framework's prose
mapping says "Command rejected: unknown subcommand 'foo'; valid:
bar, baz" out of the box.

### Per-subcommand controllers

When subcommand domains diverge significantly, each subcommand can
declare its own `controller:` field. The framework clones THAT
controller template instead of the verb-level controller for that
subcommand; absent fields fall back to the verb-level controller as
before.

```yaml
verbs: [analyze]
description: "Analyze a physical channel in detail"
subcommands:
  light:
    description: "Analyze light at a location with source breakdown"
    controller: AnalyzeLightController     # per-subcommand
    args:
      - name: location
        type: object
        required: false
        default: "here"
        scope: ["reachable"]
        validators:
          - /lib/command/validators/mustBeContainer
  chemistry:
    description: "Analyze the chemistry of a target"
    controller: AnalyzeChemistryController # per-subcommand
    args:
      - name: target
        type: object
        required: true
        scope: ["reachable"]
        validators:
          - /lib/command/validators/mustBeTangible
```

A verb whose subcommands all carry per-subcommand controllers may
omit the verb-level `controller:` entirely (`analyze` is the
canonical example — there's no meaningful bare-`analyze` behavior).
The dispatcher's resolution rule:

```
controllerName =
  (model.subcommand && command.controllerForSubcommand(model.subcommand))
  || command.controller
```

Load-time validation requires either a verb-level controller OR
every subcommand declaring its own — failing both is a load error.
Some subcommanded verbs (`settings`, `alias`, `var`, `help`,
`player`) leave the per-subcommand field unset and continue to share
their verb-level controller — variations on one theme, below; an
institution's noun never does (§ The subcommand rule).

When to reach for per-subcommand controllers vs. branch on
`model.subcommand` in a single controller:

- **Per-subcommand**: subcommand domains are largely independent
  (light propagation vs chemistry analysis share nothing
  meaningful). Each subcommand gets its own file, its own
  validators, its own tests.
- **Single controller, branch on subcommand**: subcommands are
  variations on one theme (`settings list/get/set/unset` is one
  concept with four user-facing operations).

The choice is a content-shape question, not a framework question
— both patterns are first-class.

### ⭐⭐ The subcommand rule (controllers-are-io D9)

*An act on the world is a bare verb; a transaction with an institution's
book is a subcommand of the institution's noun.* `store` is the model:
`store deposit` / `withdraw` / `receipts` are three entries in one book,
and **every subcommand binds the book as its own operand** — nothing is
inherited from the noun (`args` XOR `subcommands`, so there is nowhere
to inherit from). The shipped nouns:

| noun | subcommands that write its book | the book |
|---|---|---|
| `house` | `appoint` · `dismiss` · `draw` (beside `book` / `pnl` / `payroll` / `roster`) | the roster, the operating account |
| `job` | `post` · `claim` · `complete` · `abandon` · `fulfill` · `apply` · `quit` | the contract board (`on <board>`, the one in reach), and the applicant's side of the roster |
| `shelf` | `consign` · `reclaim` | a store's consignment shelf |
| `rack` | `check` · `reclaim` | a house's check rack |
| `store` | `deposit` · `withdraw` · `receipts` | the store book |
| `bank` | `open` · `deposit` · `withdraw` · `transfer` · `borrow` (beside `balance` / `statement` / `book`) | the customer's account at the bank |
| `title` | `transfer` · `subdivide` · `buy` · `publish` · `offline` | the parcel registry |

⚠ The edges, decided: `buy` / `sell` / `order` / `rent` / `charter` are
acts on a good; `pay` / `tip` / `collect` are acts with a recipient; a
fee-paying act (`assay`, `pilot`, `embody`) is an act; the herd verbs are
acts on animals. `lint:institution-verbs` counts the flat views that
still write a book: none, and the gate holds it there.

⭐ **A subcommand word is scoped by its noun.** `reclaim` under `shelf`
and under `rack` is one act over two books (`HeldGoodsControllerBase.
reclaimFrom`), each stanza binding its own; `wiki read`, `fight draw` and
the five nouns' `make` are their noun's word, not the global verb's.
`fight defend` is the one subcommand that IS another view's act, and
it names that view's controller (`combat/DefendController`).

**One controller per subcommand, over a base per noun.** The switch
controllers (`wiki`, `party`, `chat`, `forum`, `pack`, `group`, `soul`,
`job`, `tune`, `fight`) are each `<Noun>ControllerBase` — the shared
reads and words as **protected methods**, never module functions
(`lint:controller-functions`) — plus `<Noun><Sub>Controller` per
subcommand, each with its row (`lint:controller-rows`). The verb-level
`controller:` is whatever the bare form runs (`SoulListController`,
`JobBrowseController`, `ChatPostController` for the fallthrough post,
`WikiReadController` for bare `wiki <page>`, `TuneListController`); a noun
with no bare form (`pack`) names none. The gating a switch did once
before dispatch moves onto the base and every subcommand calls it
(`SoulControllerBase.refuseUnlessCommittee`); a `FromModule` gate that
named the switch controller names the base with `includeSubclasses`
(the wiki registry's). ⚠ A controller test now instantiates the
subcommand's controller and must bind what the view binds (the board,
the shelf) — it skips the binder.

### `fallthrough: true` — subcommands AND bare positionals

By default a YAML may declare EITHER `args:` OR `subcommands:` —
the two are mutually exclusive at load time. A small minority of
verbs (`chat` is the canonical case) want both: reserved
subcommand words for management (`chat list`, `chat join …`) AND
a bare positional shape for the hottest action (`chat <channel>
<msg>` posts). Opt in with the verb-level `fallthrough: true`
flag, which the schema enforces alongside both fields:

```yaml
verbs: [chat]
controller: ChatPostController   # the fallthrough post (one controller per subcommand)
description: "Post to a channel, or manage channel membership"
fallthrough: true
subcommands:
  list:    { ... }
  join:    { args: [{ name: name, type: string, required: true }] }
  # ... 9 more reserved subcommands ...
args:
  - name: channel
    type: string
    required: true
  - name: message
    type: string
    required: true
    greedy: true
```

Matcher behavior: a known subcommand always wins; an unknown
first token falls through to bind against the top-level `args:`;
a bind failure surfaces the original `unknown-subcommand` error
(pointing at the closest subcommand candidate). The
`model.subcommand` field is absent in the fallthrough path; the
controller branches on `model.subcommand` being undefined to
distinguish "bare post" from "subcommand call." See
[command-routing.md § Phase 3a](./command-routing.md) for the
matcher detail and [chat.md](./chat.md) for the worked example.

A YAML that declares both fields without the flag is a load-time
schema error; a YAML that declares the flag without both fields
is also a schema error.

### ⛔⭐⭐ Depth — `verb target` or `verb subcommand target`, never deeper

**Owner rule, 2026-11-10.** A command is `verb target` or `verb
subcommand target`. There is no third level: a subcommand stanza may not
declare `subcommands:` (nor `fallthrough:` — that key is the verb's).
Nested stanzas shipped in controller-liquidity W1 (D2: `cockpit layout
save <name>`, `equip set save <name>`) and were **reversed by the owner**
in W16. Three readers hold the line, and none has a ceiling to raise:

- the **schema** — `$defs.subcommand` is `additionalProperties: false`
  and has no `subcommands` key;
- `CommandDefinition.validate()` — the same refusal for a view built in
  code;
- `lint:command-views`' **depth** half — names the nesting stanza in its
  own finding (hard, zero).

The binder walks exactly one subcommand word; `model.subcommand` is that
word.

**When a noun wants a second word, it becomes a VERB.** Two cases, and
the line between them is the fiction:

- ⭐ **A non-diegetic verb takes a hyphenated compound NAME.** A verb that
  acts on the player's interface or tooling — mostly sent by the client,
  never an act in the world — is named `<surface>-<noun>`: `client-layout`,
  `client-card`, `client-shelf`, `client-style` (what were `cockpit
  layout|card|shelf|style`), `stream-rotation` (was `stream rotation`).
  The same rule names a non-diegetic **subcommand** word that would
  otherwise nest: `testharness clock-advance`, `weather-pin`,
  `weather-unpin`; `client-style plain-channel`. A hyphenated word
  tokenizes, aliases, binds and shows in `help` as one word (no gate
  rejected one — `lint:one-word`, `lint:verb-collisions` and
  `lint:subcommand-words` read the word as a string). Every `client-…`
  verb is exempt from a bar's input prefix, as `cockpit` is
  (`CommandApi.applyInputMode`).
- **A diegetic verb stays a plain word.** An act in the world gets the
  noun the player groups the acts under: `equip set save <name>` became
  **`outfit save <name>`** / `outfit wear <name>` / `outfit list`, never
  `equip-set`.

```yaml
verbs: [client-layout]          # was `cockpit layout …`
controller: …/ClientLayoutRecallController
fallthrough: true               # `client-layout <name>` still recalls
args:
  - { name: name, type: string, required: false }
subcommands:
  save:   { controller: …/ClientLayoutSaveController, args: [{ name: name, type: string, required: true }] }
  recall: { controller: …/ClientLayoutRecallController, args: [{ name: name, type: string, required: true }] }
  list:   { controller: …/ClientLayoutListController }
```

A layout named `list` is recalled with `client-layout recall list` — the
control word comes first, so a name never hides one.

## Options (`options:`)

Options are an unordered map keyed by option name. They have
**lexical scope**: tokens before the subcommand bind against the
verb's top-level `options:`; tokens after bind against the active
subcommand's `options:`. Both layers contribute to the same flat
`model` map keyed by each option's `field` (defaults to the option
name).

```yaml
options:
  long:
    short: l                   # single-char short alias
    type: boolean
    description: "Verbose output"
  format:
    type: string
    default: "plain"
    multiple: false            # default; true accumulates into an array
    field: outputFormat        # optional field-name remap
    validators:
      - /lib/command/validators/notEmpty
```

Option types: `boolean`, `string`, `number`, `object`, `objects`,
`struct`. `multiple: true` accumulates repeated `--opt v --opt v`
tokens into an array — orthogonal to `type: objects`, which makes
the option's MQL resolution plural-cardinality.

A second occurrence of a non-`multiple` option is a `bind` error
(`option --xyz specified more than once`). A boolean option given a
`=value` is also a bind error.

### `type: object` / `type: objects` on options — MQL-resolved

Options of `type: object` and `type: objects` ride through the same
resolve / preload / validate pipeline as positional fields: the
matcher runs MQL on the option's text in `CommandApi.resolveModel`
and lands an `MqlOneResult` / `MqlManyResult` wrapper on the
model. The controller reads `model.<field>.stuff` directly — no
`MqlApi.resolveOne` / `MqlApi.resolveMany` call needed.

```yaml
options:
  mql:
    type: object
    scope: [reachable]
    description: "MQL expression alternate to <path>"
  on:
    type: objects
    scope: [reachable]
    description: "MQL expression for the target(s) to bind `this` to"
```

Same `scope:` rules as a positional field: a string or string
array, defaulting to `['$focus']` when omitted; each entry runs
through `ShellApi.expandVariables`. Options never update player
focus or pronoun memory's gender-routing slot — focus drilling is
a positional-side concept.

## `payload:` — structured-form-only fields

A third top-level block, sibling of `args:` and `options:`. Fields
declared under `payload:` are populated **exclusively** through
`CommandApi.assembleFromStructured` — the text-input path
(`msh`) doesn't surface them at all. Use for content the client
composes via a GUI / editor buffer / non-textual UI: code bodies,
JSON blobs, anything that doesn't ride well through tokenization.

```yaml
verbs: [author]
controller: AuthorController
description: "Author a thing with a body"
args:
  - name: path
    type: string
    required: true
options:
  language:
    type: string
    default: typescript
payload:
  body:
    type: string
    required: true
    description: "File body — provided by the client, not typed"
  metadata:
    type: struct
    schema:
      type: object
      properties: { author: { type: string } }
```

**Field shape**: payload entries are option-shaped (the same
`OptionDefinition` taxonomy — `type` / `schema` / `scope` /
`validators` / `multiple` / `default` / `field`). Payload fields
add `required: boolean` for "the client MUST attach this key";
`assembleFromStructured` enforces it after applying defaults.

**Three rules**:

- **Text input never sees them.** A `msh author /draft` invocation
  with no structured payload binds only `path`. Body stays
  `undefined`; if `required: true`, the structured-form ingress
  fails with "missing required payload field: body" — but only
  on the structured path. The text path doesn't reject the
  invocation; it just leaves the field absent and the
  controller decides what to do.
- **Same coercion + resolution as options.** Payload fields of
  `type: object` / `type: objects` ride the same MQL pipeline as
  option-side fields; the result lands as
  `MqlOneResult` / `MqlManyResult` on the model.
- **Field-name uniqueness extends.** Payload field names can't
  collide with positional args, verb-scoped option names, or
  subcommand option names. The load-time validator catches it.

**When to use payload vs. an option of `type: struct`**:

- `type: struct` on an option: text-input rejects with
  "requires structured input"; structured-input populates with a
  single object. The field exists in the option set, the player
  just can't bind it from text.
- A `payload:` field: doesn't appear in the option set at all.
  The text user has no way to know it exists from the
  command-spec surface.

Use `payload:` when the field is conceptually never typeable
(code bodies, multi-megabyte blobs, editor-only data). Use
`type: struct` on an option when the field is option-shaped but
needs richer-than-string structure.

## Controllers

A controller is a templated `Idea` (Stuff). One file per controller
under `mud/platform/idea/cmd/<category>/<Name>Controller.ts`, with a matching
template row in the platform pack
(`content/platform/idea/cmd/<category>/<Name>Controller.yaml`) that produces a
Template doc at `/platform/idea/cmd/<category>/<Name>Controller` in the
`content` collection. The YAML view's `controller:` field is that **template
name**, including the category prefix — the dispatcher does
`StuffApi.clone('/platform/idea/cmd/' + command.controller)` for each
execution. By convention the template name matches the TS class name
(`perception/LookController`'s seed creates
`/platform/idea/cmd/perception/LookController`), but the binding is
template-driven, not class-driven. Hot-reload works because
`StuffApi.clone` consults `HotReloadApi`.

### Skeleton

```ts
import { CommandController } from '../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../api/command';
import type { MqlOneResult } from '../../api/mql';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';

interface OpenModel extends CommandModel {
  target?: MqlOneResult;
}

export class OpenController extends CommandController<OpenModel> {
  execute(model: OpenModel, context: CommandContext): void {
    const target = model.target;
    if (!target || target.stuff === null) {
      const raw = target?.raw ?? '';
      MessageApi.scene(context.commandGiver)
        .topic(MessageApi.Topics.sense.look)
        .toSelf(Mml.compose`You don't see any '${raw}' here.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'target-not-found',
        detail: raw,
      });
      return;
    }
    // ...
  }
}
```

`execute()` returns `void`. The canonical failure pattern is
**Scene.send + ctx.note** — Scene carries the player-facing prose;
the note rides the dispatch-response envelope as a structured
signal for bots / scripting / replay. See
[response-envelope.md § Envelope vs scene split](./response-envelope.md#envelope-vs-scene-split).

### Conventions

- **Template name matches the YAML's `controller` field.** The
  dispatcher resolves through
  `StuffApi.clone('/platform/idea/cmd/' + command.controller)`. The
  template seed and the TS class conventionally share the name, but
  it's the template path that's load-bearing.
- **One TModel interface per controller.** Extend `CommandModel` and
  add only the fields the YAML produces. Match the YAML's field
  names exactly — the matcher binds by name.
- **Narrow `commandGiver` with `MixinApi.isX(...)` predicates** when
  you need a subclass surface. `GoController` narrows with
  `MixinApi.isMobile(mover) && MixinApi.isContainable(mover)`. Don't
  cast to `Avatar` unless the verb is genuinely Avatar-only.
- **Reach `model.<field>.stuff`** for `type: object` and
  `type: objects` fields — the dispatcher pre-resolves through MQL.
  `stuff` is `null` (singular) or `[]` (plural) on no match; the
  wrapper carries `raw` (player-typed text post-desugar), optional
  `via` (sub-feature attribution), and optional `prep` (consumed
  preposition).
- **Fire prose via `MessageApi.scene(actor)`.** Prose is how the
  player learns what happened — Scene carries the human channel.
  See [messaging.md](./messaging.md) for the Scene composer.
- **Emit structured outcome via `ctx.note(...)`.** The
  dispatch-response envelope carries `Note[]` for bots / scripts
  / replay. Failure pattern is **Scene.send + ctx.note** at the
  same site — prose for the player, note for the machine channel.
  See [response-envelope.md](./response-envelope.md).
- **Throw on programmatic invariants**, fire Scene + note for
  player problems. A `ContainmentApi.move` failing because the
  bound Stuff isn't Containable is a programming bug; "you don't
  see it here" is player input. The `_executeOne` boundary catches
  throws and emits a `controller-error { controller, detail }`
  note that auto-proses on `shell.error`.

### Subcommanded controllers

For subcommanded verbs (`player`, `settings`, `var`), branch on
`model.subcommand`:

```ts
execute(model: PlayerModel, context: CommandContext): void {
  switch (model.subcommand) {
    case 'name':     return this.executeName(model, context);
    case 'pronouns': return this.executePronouns(model, context);
    case 'show':     return this.executeShow(model, context);
    default:
      MessageApi.scene(context.commandGiver)
        .topic(MessageApi.Topics.shell.result)
        .toSelf(Mml.compose`try \`player show\` to see usage`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'missing-subcommand',
      });
      return;
  }
}
```

Per-subcommand methods narrow the model again (`name` requires a
non-empty `model.name` string, etc.).

### Resolution outcomes — how a controller finishes

`execute` may be sync or async; return type is `void` (or
`Promise<void>`). There is no `CommandResult`. The controller
signals outcome via two channels at the same site:

1. **Scene** — `MessageApi.scene(actor).topic(...).toSelf(...).send()`
   for the player-facing prose.
2. **Note** — `context.note({ kind, ... })` for the structured
   envelope record.

The combinations:

#### 1. Plain success

Fire a Scene that describes what changed. Optionally emit a
`controller-claimed` or similar `controller-*` note if downstream
consumers (replay, scripting, achievements) need a structured
record. Most success paths just fire prose and let the absence of
a failure note speak for itself.

#### 2. Player-facing failure

Fire a Scene that explains *why* (using the same topic the success
path would have used — `sense.look`, `speech.vocal`,
etc.) AND emit a `controller-rejected { reason, detail? }` note.
The `reason` is an open-enum domain code (`target-not-found`,
`target-not-visible`, `already-open`, `cant-afford`,
`on-cooldown`); the `detail` is the same prose, suitable for
bot/script consumers that don't want to map enum codes to text.

Example — `LookController`'s non-Visible target path fires
`Mml.compose\`You can't see ${name}.\`` on
`sense.look` AND `ctx.note({ kind:
'controller-rejected', reason: 'target-not-visible', detail: name })`.

#### 3. Silent success

Just don't fire prose. There's no "auto-emit tail" — controllers
that have nothing to say to the player simply don't call
`Scene.send`. The envelope still rides with `outcome.status:
'ok'` and whatever notes the controller did emit.

#### 4. Chain pass-through (retired)

The `{ success: false, pass: true }` shape is gone. The
recency-stack-with-fallback pattern lands via dynamic command
contributions instead — see [Dynamic contributions](./command-routing.md#dynamic-contributions-the-retired-pass-true-replacement)
in command-routing.md.

#### 5. Throw — programmatic invariant failure

A throw inside `execute` bubbles to `_executeOne`'s boundary,
which catches it and emits a `controller-error { controller,
detail }` note (which auto-proses on `shell.error` via
the dispatcher's framework-failure sweep). Use this for cases
that shouldn't happen: a `Mobile` mover that isn't `Containable`,
a `target.stuff` that fails an `instanceof` narrow that the
validator was supposed to catch, etc. Don't throw for player-input
problems — fire Scene + `controller-rejected` note instead.

#### 6. Re-dispatch — `CommandApi.forceCommand(giver, text)`

A controller can run a second command on the same giver, stamped
`forced: true` on the resulting Command frame. Used by
`MobileMixin.traverse` for the auto-look-on-arrival; future
NPC-script and admin verbs will use it too. The forced command's
envelope is independent of the outer dispatch.

## Discovery — wiring the verb to the recency stack

The verb has to land on a giver's recency stack to be dispatchable.
Pick the class or mixin whose presence implies the verb is
appropriate, and add a `static commandContributions` field:

```ts
class Throne extends Stuff /* ... */ {
  static commandContributions: CommandContributions = {
    self: [],
    inventory: [],
    environment: ['posture/sit.yaml'], // grants `sit` to anyone in the room
    peers: [],
  };
}
```

Buckets:

| Bucket | When the verb lands on a giver's stack |
|---|---|
| `self` | Always — at host registration. Owner-issued verbs (`look`, `inventory`, `say`). |
| `inventory` | When this thing is in the giver's inventory. A wand grants `zap`. |
| `environment` | When this thing is in the giver's environment. A throne grants `sit`. |
| `peers` | When this thing is a peer `CommandGiver` in the same environment. A conversational NPC grants `talk`. |

Choose the smallest concept that owns the verb. A spatial verb goes
on a spatial mixin (`MobileMixin` declares `go.yaml`, `open.yaml`,
`close.yaml`); a description verb on `VisibleMixin`; an Avatar-only
admin verb on `Avatar`'s static `commandContributions`. Don't pile
verbs onto `Avatar` "because every avatar has them" — declare on the
feature mixin and ensure every avatar composes it.

`perception/focus.yaml` is the canonical "this verb is meaningful only
when the giver has X" example: it lives on `FocusedMixin`, so an NPC scripted
without `FocusedMixin` simply doesn't see `focus` on its recency
stack.

## ⭐⭐ The liquidity contract — any controller can be replaced

A controller is the act's **input and output and nothing else** (controllers-are-io
D14, controller-liquidity). Re-point the view's `controller:` at another class and
every state change, reason, gate, duration and money leg is what it was, because
the object decided them. What that takes, and the gate that holds each line:

| the controller may | the controller may not | held by |
|---|---|---|
| read the bound model; ask the object for a plan (`fooPlanFor(actor, …)`) | decide a rule, a threshold or a duration | `lint:controller-decisions` (pinned at its floor) |
| engage the plan (`engagePlan`) and render its reasons and facts | write the world (`set*`/`add*`/`record*` on another Stuff) | `lint:controller-mutations` |
| — | ask a permission — `AccessApi.can*`, `holdsOffice`, `mayKeep`, … | `lint:controller-gates` (the remaining sites are named in its header) |
| — | pick WHICH act the player meant | `lint:multi-act` (see the ladder below) |
| — | search the world for its own instrument | `lint:controller-resolution` |
| — | close a completion over `this` | `lint:completion-this` (**0**) |
| — | key a person on `getTemplatePath()` | `lint:lineage-keys` (**0**) |

⭐ **The permission is the method's.** A model method that reads or writes
something protected takes the actor (`by`) and asks the predicate itself
(`LettingWarren.let(…, by)`, `Bailer.spudPlanFor(actor)` asking `AccessApi.can`
on the room, `Organization.apply`); every other caller — a worded replacement, a
brain, a script — goes through the same door (D9; call-security.md § *the method
asks who*).

⭐ **Every refusal before every write; no money before a refusable write** (D10).
A plan IS the statement that nothing refuses: the mint, the accountability record
and the settle live in the plan's `onComplete`/`run`. An instant act is
check-then-act in one model method (`PlatBook.sell`, `Pilot.sellWaterTo`).

⭐ **A planner that cannot decide returns choices** (`ActChoices`, `ok:
'choose'`) and the controller picks a default, refuses with the list
(`choiceLine`) or asks (`chooseAmong`) — and a replacement may do any of the three.

The exemplar replacement is `HarvestWordedController`:

```typescript
export default class HarvestWordedController extends HarvestController {
  protected static override refusalWords(r: HarvestRefusal): Composed { /* … */ }
  protected static override beginWords(f: HarvestBegin, giver: Stuff) { /* … */ }
  protected static override doneWords(f: HarvestDone, giver: Stuff) { /* … */ }
}
```

⚠ **Word methods are `protected static`, read off the instance's class before the
act engages** (`const words = this.constructor as typeof HarvestController`), so a
replacement's override is the one that runs. They run at completion, after the
dispatcher destructed the controller, and a destroyed Stuff answers a method call
with a silent no-op. *A completion closes over values and the class, never over
`this`* — `lint:completion-this` reads every form one can be written in.

## ⭐⭐ The remedy ladder — one controller, one act

A controller that is several acts (it switches on a subcommand, on a typed word,
or on what kind of thing its target turned out to be) takes the **first rung
that fits**:

1. **One act on several kinds of thing** → each thing answers the same act
   behind one protocol; one controller (`heat` → `Heated.takeHeat` on three
   hosts; `fell` → `Fellable`). A head that was really another verb's act
   retires into that verb (`heat pot` → `put pot on hearth`, `fell log` →
   `cut`, `belay off` → `untie`, `char 0.5` → `draught`, `tan hide` as a check
   → `look pit`).
2. **A manner of the same act** → an option (`wash --hard`).
3. **Different acts the player already groups** → subcommands of a noun, one
   controller each over a shared `<Noun>ControllerBase` (`notify show|set|move|
   remove`, `fight assess`, `berth roads`, `client-layout recall`). ⛔ Never a
   second level: a noun that needs one becomes a verb (§ Depth — `outfit
   save`, `client-layout save`).
4. **Different shapes of one sentence** → separate shapes of one word, each with
   its own controller (`throw`, `watch <stream>` vs `watch <stream> on <screen>`).
5. **None fits** → a new word, with the four failures written down (`spud`
   beside `bore`; `paste` beside `fit`).

`lint:multi-act` counts the shapes a controller shows; its `subcommand` arm is a
hard **0**, and each remaining `arg-word`/`target-kind` site is named, with why it
is one act, in the gate's header.

## Controller template row

For every controller class, drop a one-liner template in the platform
pack at `content/platform/idea/cmd/<category>/<Name>Controller.yaml` with the
correct class path. `PackApi.install` writes the Template doc into
`content` at boot; `StuffApi.clone` picks it up on dispatch.

```yaml
# packages/content/platform/content/platform/idea/cmd/perception/FocusController.yaml
class: /platform/idea/cmd/perception/FocusController
data: {}
```

Without the row, `_executeOne`'s clone fails at runtime — surfaces
as a command-level failure but a confusing one, since the YAML view
loaded fine. The template row is the boring-but-essential third leg.

## Variable interpolation in YAML strings

`scope:` and `default:` strings flow through `ShellApi.expandVariables`
at bind time, so `$focus` and stored vars (`$<name>` from
`var set NAME VALUE`) expand to the giver's live state. `$$` is left
intact for MQL.

Only one synthetic var ships in v1: `$focus` on `FocusedMixin`. New
synthetic vars get added by declaring `static syntheticVars` on the
mixin that owns the underlying state — see
[shell-environment.md § Variable interpolation](./shell-environment.md#variable-interpolation).

Pronoun words (`me`, `here`, `it`, `him`, `her`, `them`) are MQL
keywords, NOT shell vars. Typing `look here` works because MQL's
pronoun seed handles it, not because of variable expansion. There is
no `$me` / `$here` / `$it` alias.

## Multi-positional verbs

Multi-positional verbs use `prepositions:` as boundary markers so the
matcher can split positionals naturally — and so each field can fall
to its `default:` independently when the player skips it. Canonical
example (`give`, hypothetical):

```yaml
verbs: [give]
controller: GiveController
args:
  - name: gift
    type: object
    scope: "inventory"
    default: "$focus"
  - name: recipient
    type: object
    scope: "peers"
    prepositions: [to]
    default: "me"
```

Resolution table:

| Player types | Resolution |
|---|---|
| `give flower bob` | gift=flower, recipient=bob (positional fill in order) |
| `give flower to bob` | gift=flower, "to" consumed by recipient, recipient=bob |
| `give flower` | gift=flower; recipient defaults to `me` |
| `give to bob` | gift sees `to` belongs to recipient → defaults to `$focus`; recipient consumes "to", binds bob |
| `give` | both fields default → `$focus` and `me` |

The matcher's lookahead is what makes "skip an earlier defaulted
field by typing a later field's preposition" work. Without
prepositions on later fields, players can't skip middle defaults —
`give flower` always reads as `gift=flower`, never as
`recipient=flower`. That matches English ordering anyway.

## Player vs dev command styles

The framework's command spec is dual-shaped: positionals + options +
prepositions. That covers both audiences without a mode toggle:

- **Player-facing commands** lean on **prepositions** for ergonomic
  field-skipping (`give flower to bob`).
- **Dev/system commands** lean on **options** (`mkroom hall -z dungeon`)
  for the same purpose in unix-style.

A field can be expressed as both a positional (with optional
preposition) AND an option (via `OptionDefinition.field` binding to
the same target). Both forms can coexist on the same YAML; the help
system can render layered help when both exist.

## Cache invalidation (dev)

`CommandApi.getCommand(filename)` caches the parsed YAML for the
process lifetime. When you edit a YAML in-flight:

```ts
CommandApi.invalidate('look.yaml');     // drop one entry
// next CommandApi.getCommand('look.yaml') re-reads from disk
```

Live recency-stack entries that already hold a reference to the old
`CommandDefinition` keep using it until they pop. The next
`applyContainmentDelta` / `applyShadowDelta` push picks up the
reloaded definition. For most dev workflows, "edit YAML →
`CommandApi.invalidate(...)` → move yourself in/out of the affected
container" is the round-trip.

Wiring full HMR for command YAMLs (file-watcher → invalidate → re-poke
the stack) is a future task.

## Testing

Tests live in `__tests__/` next to the controller (Vitest). Two
levels:

- **Unit:** drive the controller directly with a synthetic
  `CommandContext` and a hand-built model. Skips the matcher and
  MQL — fastest, narrowest.
- **Integration:** call `giver.executeCommand(text)` on a fixture
  giver. Exercises the whole pipeline (parse → match → assemble →
  resolve → validators → execute → auto-emit).

`FocusController.test.ts`, `GoController.test.ts`,
`OpenController.test.ts`, `SettingsController.test.ts` (the `settings`
controllers), and `VarController.test.ts` are good integration-test references.

## Cross-references

- [command-routing.md](./command-routing.md) — the dispatch pipeline.
- [command-parsing.md](./command-parsing.md) — `msh` tokenizer and
  parser pluggability.
- [mql.md](./mql.md) — MQL internals (resolver, scope-walk,
  predicates, pronoun memory).
- [../mql-grammar.md](../mql-grammar.md) — MQL grammar reference for
  players / authors writing queries.
- [shell-environment.md](./shell-environment.md) — `$focus` /
  variable interpolation, settings/var commands.
- [messaging.md](./messaging.md) — Scene composer, MML, sensor
  routing.
- [hot-reload.md](./hot-reload.md) — `StuffApi.clone` +
  `HotReloadApi`; controllers ride this for HMR.

## History — controllers-are-io (MR !527, 2026-11)

Every view now declares ONE verb (`lint:one-word`), a `category:`
(`lint:command-views`) and, at most, a removable `defaultAliases:` list;
77 extra words on 65 views were deleted or minted as the five default
aliases (`l`, `i`, `h`, `?`, `'`) — W6, `831bff42b^..3f6a71578`. Where the
rarer word held the file it moved (`ignite` → `light`, `plough` → `plow`);
`make` became the shell's `do`; silk's `reel` became `unwind`; mining's
`drive` became `drift`. Institution transactions became subcommands of
their noun (`house appoint`, `job apply`, `shelf consign`, `rack check`,
`bank …`, `title transfer`) — W7–W8, `848adc897^..76e2d22b6`.

## History — controller liquidity (MR !561, 2026-11)

Build range `14af1e8ba..726c1f195`. What shifted between design and code:

- **Quoting replaced greedy for object names** (D3, W5 `ca1547ca8`,
  `a64187aee`). The binder folds a leading article; a name with a space in
  it is quoted; greedy survives on prose only. The shipped doctrine *"a
  prepositional object arg is born `greedy: true`"* and `lint:reachability`
  arm G (which ratcheted toward MORE greedy) were reversed;
  `lint:greedy-object` is a hard 0.
- **Nested `subcommands:` shipped and were reversed** (W1 `e21135a65` →
  W16 `8c41a78a4`). A command is `verb target` or `verb subcommand target`;
  the five nested forms became verbs (`client-layout|card|shelf|style`,
  `stream-rotation`, `outfit`), and `model.subcommandPath` /
  `subcommandKey` / `getSubcommandChain` are gone. See § Depth.
- **`values:` became `type: enum`** (W1 → W22 `726c1f195`): the closed
  word list was first a field on any arg, then its own type; the schema
  refuses `values:` elsewhere and requires it on `enum`.
- **One controller, one act** (W6–W13): every multi-act controller walked
  the remedy ladder (§ The remedy ladder); two rung-5 words were minted
  (`spud`, `paste`), and five heads retired into existing verbs (`heat
  <pot>` → `put … on`, `fell <bole>` → `cut`, `belay off` → `untie`,
  `char <n>` → `draught`, `tan` as a check → `look`). W18–W19 undid two
  false unifications (`stir`/`knead`/`churn`, `sweep`/`rake`). `survey`
  retired in W17 (`analyze rooms`, `measure paint`).

## History — size and carrying (2026-11-12)

`39d4ba23e..50f562ed4`. `depth:` and the reserved `--top`/`--open`/`--deep`
flags were deleted (one reach rule, D17); `mustNotBeShutAway` folded into
`canReach`; `readies:` joined `FieldDefinition`. `get` became the
receiving act and `put X in <person>` handing ([carrying.md](./carrying.md)).

⟲ **Superseded at review (W10, owner 2026-11-14 — *the command def
predicts everything*):** `readies:` was **retired** from `FieldDefinition`
— no implicit interpreter act; an instrument verb uses the tool where it
sits, and a thing in a shut or packed holder is refused naming the fix.
`get` is not a separate receiving act any more: every way onto a body is
`ContainmentApi.move` (W8/W10i), and `get` alone refuses a pick-up the
routing would only set back down (`Carrying.wouldSetDown`). The whole
build is `39d4ba23e..HEAD` (MR !576).
