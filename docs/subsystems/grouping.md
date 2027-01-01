# Grouping

The grouping substrate is the answer to a recurring problem in the
social cluster: there are several distinct sources of "the set of
Stuffs that share some affiliation," and every consumer that needs
to compute an audience, gate a permission, or address a cohort
should be able to ask one question — *who's in this group?* — without
caring which source is on the other end of the wire.

The three v1 sources are:

- **Groups kept at paths** — a `group` document at a path under whoever
  it belongs to (paths W3, D5): `~/groups/stargazers` is yours because your
  home is; `/guild/moderators/members` is the guild's. **The pen at the
  path is the owner** — there is no stored owner and no owner role.
- **MQL queries** — read-time evaluations of an MQL query string;
  the membership IS whatever the query resolves to right now.
- **Per-Avatar contacts** — a named list stored on the owning
  Avatar via `ContactsMixin`.

⭐ **A fourth provider shipped with the party build:** `PartyGroupProvider`
(`lib/party/PartyGroupProvider.ts`, `source: 'party'`). A `Party` owns its
own roster rather than backing onto a managed `Group` — see
[party.md](./party.md) § *The governing decision: a party owns its own
membership* — and registers `party:<path>` so combat, chat, and any other
`GroupRef` consumer resolve party membership through this same facade,
unchanged. The provider is stateless: the id in a `party:<path>` ref is
the `Party` Idea's own `templatePath`.

These are not the same shape under the hood (one is a document at a
path, one is a query string, one is mixin state on Avatar). The grouping
substrate is what lets `GroupApi.membersOf` return a
`Promise<Stuff[]>` from any of them without the caller branching.

Chat is the first non-trivial **consumer** of the substrate: a
player-created `Channel` carries a `groupRef` pointing at its
membership source (a group's path today; potentially an MQL group
or contacts list tomorrow), and the chat audience walk routes
through `GroupApi.membersOf(groupRef)`. See [chat.md](./chat.md).
The reason for the indirection — chat consumes the facade rather
than providing its own — is composition: a channel backed by "every
member of guild X" or "all my friends" works without the chat
substrate caring how membership is sourced.

Consumers in v1 are chat's audience computation and the group-DM-
to-channel promotion path. Future consumers — directed-broadcast
targeting verbs, permission gates, effect-by-cohort — plug into the
same surface without changes.

## The `GroupRef` shape

A `GroupRef` is either a group's **absolute path** — a `group` document
kept there — or a typed string `source:id`, whose first colon separates
the provider's source key from its opaque id. `managed:` is gone, not
aliased (paths D5).

```ts
export type GroupRef = string;
GroupApi.parseRef(ref): { source: string; id: string }; // a path → { source: '/', id: <path> }
```

| Source     | Ref                                       | Id portion                       |
|------------|-------------------------------------------|----------------------------------|
| a path     | `/guild/moderators/members`               | the path itself                  |
| `mql`      | `mql:<query>`                             | the MQL query string             |
| `contacts` | `contacts:<ownerPlayerId>:<label>`        | `ownerPlayerId` then label       |
| `party`    | `party:<path>`                            | the party Idea's path            |

The MQL case is the reason the parse splits on the first colon only: a
query like `mql:species:robustus and online` legitimately contains
further colons. The `contacts` provider does its own split on the id
portion to peel off the owner before treating the rest as the label.

⭐ **A `GroupRef` is a stored key, never a typed word** (naming overhaul
D-B9). Players name a group as a relation of theirs — `~friends`,
`~fighter-guild`, `~party` — and the holder answering the name supplies
the ref (`Relating.groupRefOf`). `notify` refuses a typed `source:` ref.
⭐ The `group` verb and the `--allow` / `--group` options name a group kept
at a path **by its path or the shortest trailing part that names one of
yours** (`GroupApi.named`): your own `~/groups/<word>` first, then
`GrammarApi.pathAmong` over the groups you are on, trusted with, or hold
at your home; a tie is refused naming the paths.

## The provider contract

Each source registers a `GroupProvider` implementation. The contract
is small enough to be worth seeing in full:

```ts
export interface GroupProvider {
  readonly source: string;
  members(id: string): Promise<Stuff[]>;
  roleOf(playerId: string, id: string): Promise<GroupRole | null>;
  isMember?(playerId: string, id: string): Promise<boolean>;
  onChange?(id: string, cb: GroupChangeListener): GroupChangeHandle;
}
```

`members` is the canonical read; `roleOf` is the canonical role
projection. Both are **mandatory** — every provider projects its
native concept into the coarse `'owner' | 'admin' | 'member'`
vocabulary, even when the underlying source has no native role
hierarchy. The contract is intentionally lossy: sources with no
role concept (`mql`, `contacts`) project every materialized entry as
`'member'`; richer hierarchies (a future guild provider with
leader / officer / member) fold their native roles into the coarse
vocabulary as best they can. `null` is reserved for "not in the
group at all." Making `roleOf` non-optional forces each provider
author to think about the projection at write time rather than
inheriting an implicit default.

`isMember` and `onChange` remain optional. When a provider doesn't
override `isMember`, the registry derives it from `roleOf` (member
iff `roleOf` returns non-`null`). `onChange` is best-effort live
notification: callers register a listener keyed by ref id, and the
provider fires it after every membership mutation. The handle's
`cancel()` removes the listener. Providers without a viable change
feed (the MQL case) return a no-op handle and document the
limitation.

No provider is writable. A group kept at a path is written by
`GroupLogic` alone, through the kept transport (below).

## `GroupRegistry` and `GroupApi`

The registry is a singleton Idea at `/platform/idea/registry/GroupRegistry`.
Its `onCreate` instantiates the `mql` and `contacts` providers (the party
build registers `party` at its boot) and indexes them by source, and holds
`ManagedGroupProvider` — since paths W3 only the **change listeners** of
the groups kept at paths. It follows the **catalogue / registry naming
convention**: registries hold *code*; catalogues hold *data*.

⭐ **A path ref is never read here.** `GroupLogic` is the keeper of the
`group` kind — `DocumentApi.readKept` admits only the kind's keeper module
(paths D3) — so `GroupApi.membersOf` / `roleOf` / `isMember` route a ref
that starts `/` to `GroupLogic`'s own read, and every other ref to the
registry's provider by its prefix. `GroupRegistry.membersOf(<a path>)`
throws (*read it through GroupApi*); `onMembershipChange` routes a path to
`ManagedGroupProvider.onChange`.

`GroupApi` is the caller-facing facade:

- **reads** — `membersOf(ref)` (in the world), `rollOf(path)` (every member
  key, a vote's and a report's), `roleOf`, `isMember`, `nameOf(path)` (its
  title, else its leaf), `groupsOf(keys)` (the groups listing any of a
  person's character keys), `onMembershipChange`, `parseRef`, `registry()`;
- **the code's writes** — `ensureGroup(path, { title, purpose })` (gated to
  `PackLogic` and `AccessRegistry`), `ensureMember` / `dropMember` (gated to
  `PackLogic`, `AccessRegistry`, `EmploymentLogic` and the wire harness's
  purge), `ensureMemberForTest` (`@TestOnly`);
- **the verb's acts** — `named`, `make`, `add`, `remove`, `setRole`,
  `roster`, `disband`, `rename`, `mine`: the actor taken from the execution
  context, the pen asked at the act, each answering `{ ok, facts }` or a
  refusal by its row.

The class ends with `SecurityApi.decorateApiClass(GroupApi)`.
`GroupRegistry.canDestruct()` vetoes destruction.

## The four providers

### Groups kept at paths (a ref that starts `/`)

A `group` document (the platform kind `documents/kinds/group.kind.yaml`,
`filed: kept`, kept by `GroupLogic`): `members` (identity paths), `admins`
(absent, not empty — people the pen holder trusted to add and remove),
`title` (what a line calls it: *the Moderators' Guild*), `purpose`. Card
keys `members` and `admins` find a person's groups in one indexed read.
Filed through `DocumentApi.fileKept(kind, <parent>, data, { leaf })`;
deleted through the plain `DocumentApi.delete`, whose gate is the pen.
Every write runs in the group's own turn (`DocumentApi.keptTurns('group')` at
its path, never its folder's: a roll lies under an organization or a body
whose path is another keeper's turn), a rename in both ends' at once, and
announces itself through `ManagedGroupProvider.fireChange(path)` and a
refresh of each touched member's resident groups.

`members(ref)` materializes each key through `findByTemplatePath` — an
**online filter**: an absent member materializes to nothing. `rollOf(path)`
is the whole roll, present or not.

### MQL (`source: 'mql'`)

Read-only. The ref's id portion IS the query string. `members(id)`
delegates to `MqlApi.resolveMany(query, { commandGiver, scope: 'online' })`
and returns the result set.

The provider takes the first registered Avatar as the commandGiver —
the resolver requires one and the `online` scope semantics don't
depend on which viewer drives the read. If no Avatars are online,
the result is empty (the resolver can't run without a viewer).

`onChange` is a documented v1 limitation. The `mql-subscription`
substrate keys live subscriptions to an `Interactive`, which a
server-side group consumer doesn't have. Three resolutions exist
in the risk doc (synthetic Interactive / lower-level resolver seam /
polling); the v1 choice is **no live updates**. Listeners install
cleanly and silently never fire. Callers wanting reactive MQL-backed
membership poll explicitly.

### Contacts (`source: 'contacts'`)

Read-only, model-B per-Avatar. Storage lives on `ContactsMixin` as
a `Set<ContactEntry>`; the provider is a viewer over that state.

The ref shape is `contacts:<ownerPlayerId>:<label>`. `members(id)`
splits on the first colon of the id portion to peel off the owner,
finds the owner's Avatar by playerId, and resolves each
`ContactEntry` according to its kind:

- `avatar` entries → `PlayerApi.findAvatarByPlayerId(playerId)` (online filter).
- `npc` entries → `StuffApi.findByTemplatePath(templatePath)`
  (only currently-cloned NPCs surface).

**Owner-only privacy** is enforced at the provider boundary, not at
the verb side. The provider reads the current command's giver from
`ExecutionContextApi.getCurrentCommandContext()` and returns an
empty set if the asker isn't the owner. Programmatic calls with no
command context bypass the gate — only the verb path is privacy-gated.
Placing the check on the provider means any cross-cutting consumer
(audience computation in chat, future targeting verbs) gets the
same privacy guarantee for free.

### Party (`source: 'party'`)

Read-only, stateless. A `Party` Idea owns its own roster rather than
backing onto a managed `Group` — the `party:<path>` id is the Party's own
`templatePath`, so `members(id)` resolves straight through the object
graph with no separate store to keep in sync. See
[party.md](./party.md) for the full shape (roster, roles, combat-side
resolution); this facade entry is the whole of what grouping needs to
know.

## The pen is the owner (paths D5)

There is no owner field and no owner role (`GroupOwner` and the `Group`
class are deleted). **Whoever holds the pen at the group's path —
`AccessApi.canAtPath(actor, 'write-document', path)` — holds the group**:
makes, deletes, renames it, grants and revokes `admin`, adds and removes.
An `admins` entry adds and removes members, nothing else. The pen is asked
at every act, never read from the document. Handing the path hands the
group with nothing rewritten.

- `~/groups/<name>` is its maker's by the home rule; its maker is its first
  member.
- A pack's group gets title over **its own path** granted to its holder
  (paths D6 — [content-packs.md](./content-packs.md)), so the lounge's roll
  at `/world/lounge/groups/lounge` is not changed by the lounge group's own
  members though they hold `/world/lounge` around it.
- A group-held EXTENT's mutation authority (`canMutateZone`, a wiki
  namespace's moderators) is the pen at the group's own path, one level
  deep: a group path held by a group grants that group's members, never a
  further step ([access.md](./access.md)).

Roles project as `admin` · `member` (a party still answers `owner` for its
captain). ⭐ **The roster** shows to the path's readers **and the group's
own members and admins** — so a guild member reads the guild's roll though
the guild's books are its seats'.

⭐ **The account-wide match** (D5): a roll lists one character's identity
path; `Contacts.refreshGroups` asks `GroupApi.groupsOf` with every character
of the account (`getUser().playerIds`), so either character holds the group
resident. Renown's group scope reads those resident groups in memory.

⭐ **A committee is a group that holds title** (`{kind: committee, parcel: <path>}`, [employment.md](./employment.md)), and is only
as independent as the pen over its roll. Whoever holds that pen adds and removes members for ever, so a committee nobody should be
able to pack holds its OWN roll: a pack's `holder: { group: <the group itself> }`. ⛔ Never while it is empty, for then nobody can join it.
So a pack ships it held by the pack's team, somebody adds the first member with `group add`, and the pack's `holder:` is then changed to the
group. The installer moves the title at the next install because the holder it replaces is a group that had it by a grant; a title the
**Prime Minister's office** holds never moves that way (`ParcelRegistry.cameFromAPack`), and `title transfer` refuses it too, since a
group's path is no zone. So never ship such a roll held by an office.

⭐⭐ **P29 — what the pen must not reach.** A group is now a document anyone
with the pen authors, so what was the Compact's is fenced at the act:

- the **axis groups** `/platform/groups/{wizards,archwizards}` refuse every
  `group` act (`group-kept-by-code`) whoever holds `/platform` — only
  `wizard grant|revoke` and the deploy seed (`AccessRegistry`) change them;
- a **body's roll** counts only a group kept under the body's own path
  (`FloorLogic` refuses another at the read);
- a **pack's group** lies under its root or a root it claims, and a title
  or a group holder names a group a pack in its chain declares.

#265: the change listener calls `refreshGroups` on the host through one
bound reference that is a promise in every case
(`Promise.resolve().then(() => host.refreshGroups())`) and awaits nothing it
does not own — a host answering through the proxy with no promise no longer
throws inside the provider.

## The `group` verb suite

`documents/cmd/social/gathering/group.command-view.yaml`; each subcommand its own
controller over `GroupControllerBase` (which only names the group through
`GroupApi.named`). Input and output only: one `GroupApi` act, then its row.

```
group make <name>           → ~/groups/<name>; group make <path> where you hold the pen
group add <group> <person>  → <group> a path or its shortest suffix — the pen or an admin
group remove <group> <person>
group role <group> <person> admin|member   (owner is refused: the pen is the owner)
group rename <group> <new>  → the group moves to a sibling path; nothing retargets
group delete <group>
group show <group>          → the roster, to the path's readers and its own people
group list                  → your groups by path, each with your role (holder · admin · member)
```

Every line is a row under `documents/reasons/group/` (refusals in
`group/refused/`); the transcript's lines verbatim (*You made the group
~/groups/stargazers. You hold it.* · *Alice is now a member of the
Moderators' Guild.* · *You do not hold the pen at …* · *A group has no
owner role: it is held by whoever holds …*). A person added must be a
player (`group-players-only`).

The suite is **exposed via composition on `ContactsMixin`**, which
declares `commandContributions.self = ['social/contacts.yaml', 'social/group.yaml']`.

**The guild's roll** (paths D7): `/guild/moderators/members`, required by
the saxonberg pack and held by the guild's organization; the guild's
house counts `roll: { group: /guild/moderators/members }`, and admission
through the ad adds the member to it (the membership seat names it:
`roll:` on the position). The hire is the record of how they came in.
An organization's seats read and write only rolls kept **under its own path**;
a `roll:` anywhere else is held by nobody, admits and strikes nobody, and is a
diagnostic at the hire.

## Future directions

Several layered features were scoped out of v1, named here so the
grouping substrate's shape stays legible to future builds:

- **Predicate / dynamic groups beyond the MQL provider.** The
  MQL provider already covers the "membership is a live query"
  case. A richer predicate language with cached recompute, defined-
  by-author segments, and a non-`Interactive` resolver seam is the
  natural Layer 2 evolution.

- **Nested / composite groups.** A "group of groups" — a faction of
  guilds, all my sections, the union of two teams. Defers
  until a consumer actually needs it. The facade is the right place
  to compose; concrete providers stay flat.

- **Shared grant primitive.** A `(GroupRef, role) → capability`
  pattern that would let multiple consumers share their role →
  permission mapping rather than each writing its own. v1's chat
  audience computation and group-DM promotion are not enough
  consumers to justify the extraction. The right time is when a
  third consumer (a permission gate, a targeting verb) repeats the
  shape.

The recognition family — per-bucket notification policy, display
lensing per viewer, recognition state — stays in
`social-graph-slate.md` for the recognition build. Grouping
supplies membership and the coarse role; recognition layers
viewer-dependent semantics on top.

A group can additionally BE a **committee** — the meta-layer role a
group plays when it holds parcel title over a subdivision
(derived, never flagged: [access.md](./access.md) § The committee;
reads on `CompactApi`). Committee chat channels bind the committee
group's ref like any bound channel — the substrate is unchanged.

## Related

- [chat.md](./chat.md) — grouping's first multi-shape consumer;
  channel membership routes through `GroupApi.membersOf(groupRef)`.
- [contacts.md](./contacts.md) — `ContactsMixin`'s storage shape and
  CRUD verbs; the substrate the contacts provider views over.
- [messaging.md](./messaging.md) — `MessageApi.scene(...)` and the
  Sensor delivery chokepoint; audience computation feeds into Scene
  composition.
