# Groups by path — a managed group is a document under whoever it belongs to

> **Status: BUILT** ✅ — the paths build (W3, MR !905, 2026-12-18): a managed group is a `group` document at a path
> (`filed: kept`, kept by `GroupLogic`), its ref is its path (`managed:` gone), the pen at its path is the owner (no owner
> field, no owner role; `admin` adds and removes), the roster's readers are the path's, packs require groups by path with a
> holder over the group's own path, `group make` keeps one at `~/groups/<name>`, and the guild's roll is
> `/guild/moderators/members`. See [grouping.md](../../subsystems/grouping.md).
> **Left:** nothing designed here. (A subject's curated audience at `<subject>/members` ships as an ordinary group path.)
> **Size:** a tail, beside subjects by path ([forums-full-slate](./forums-full-slate.md) § 6).

From the path audit ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit*, candidate 2):
*anything a body, a place or a person owns, and others need permission over, wants to be a path.*

## What ships ([grouping.md](../../subsystems/grouping.md))

- **Four providers, one question** (*who is in this group?*): **managed** groups (stored), **MQL** queries (computed on
  read), **contacts** lists (private, on the character), **parties**. A consumer holds a `GroupRef` — `managed:<id>`,
  `mql:<query>`, `contacts:<owner>:<label>`, `party:<path>`.
- **Only managed groups are stored things** (`groups`): a name, members with roles (`owner · admin · member`), and a typed
  `GroupOwner` — `system`, `player`, or `office` — **already the parcel's owner shape**, resolved on read (so handing an
  office hands every group it owns).

## The design

1. **Only managed groups move to paths.** MQL and contacts are computed or private, not owned documents; a party already
   names itself by path.
2. **A group is a document at a path, under whoever it belongs to:**
   - the Moderators' Guild's roll at `/guild/moderators/members` — the roll the guild's body counts as its house's (floor:
     *bodies at paths*);
   - a subject's curated audience at `<subject>/members`, beside the subject (forums-full-slate § 6);
   - the Compact's committees under `/compact/committees/…`;
   - your own groups under `/home/<you>/groups/…`.
3. **The pen replaces the stored owner** — the typed owner becomes **title of the group's path**
   ([parcel.md](../../subsystems/parcel.md), [access.md](../../subsystems/access.md)): **owner** is whoever holds the path;
   **admin** is a delegated grant on it (may add and remove members); **member** is membership. One ownership answer for
   everything — *who holds this path*.
4. **The ref becomes the path** — `managed:<id>` gives way to the group's path, a key one can read and browse. Players still
   **name** groups as relations (`~friends`, `~fighter-guild` — grouping.md: *a GroupRef is a stored key, never a typed
   word*).
5. **Who may read a roster is the path's readers** — a guild makes its roll public or members-only by the same reader rules
   as everything else.
6. **Packs ensure groups by path**, not by name (content-packs' `requires.groups`).
7. **No legacy shims** — the existing groups are packs' seeded ones and a few players' own; pre-alpha the rule is to reset
   content at deploy, so packs re-seed at their paths.

**Unlocks:** a guild's membership is **the guild's to govern by its own rules**; the floor's bodies count a roll by path;
subjects, groups and bodies sit together under the same owner.
