# Antipatterns — Layer: tests

Read when writing a unit test, a wire drive, an e2e walk or a bench. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Testing the layer you wrote instead of the layer a player reaches
> **ap** · reach `layer:tests` · guard `judgment` · caught `drive` · live
> **Rule:** Don't stop at an Api-level test — also assert the class is composed, the verb contributed and the content seeded, then drive it.

A test that calls the Api directly proves the Api works. It proves nothing
about whether anyone can *get* to it — and the gap between those two is
where features die silently.

The furnishing build produced four real defects and **all four lived in
this gap**, none of them visible to a green suite:

| What was tested | What was broken |
|---|---|
| `PersistentLocation`'s fields round-trip | the class composed no `StagedMixin`, so every seed's `props:` was inert and **no fixture ever landed** |
| the bed seed's YAML says `restQuality` | `SeederManager` is insert-only, so the live row **never updated** |
| `SlotApi.occupyAll` puts a body in a bed | nothing contributed `posture/lie.yaml`, so **no player could issue `lie`** |
| ...the same test | no actor composed `SlottableMixin`, so the verb **rejected everyone** |

Each test was correct. Each passed. The feature did not work.

### BAD (proves the mechanism, asserts the feature)

```typescript
SlotApi.occupyAll(bed, body, ['lie:1']);
expect(body.getOccupiedHost()).toBe(bed);   // true, and irrelevant
```

### GOOD (assert the reachable surface too)

```typescript
// The verb exists for the actor that must issue it...
expect(PosedMixin(Good).commandContributions.self)
  .toContain('posture/lie.yaml');
// ...and the actor satisfies the validator that gates it.
expect(MixinApi.hasMixin(Creature, Mixins.Slottable)).toBe(true);
```

**Three reachability questions to ask of any new feature**, because each has
its own silent failure:

1. **Is the class composed?** A mixin that is never applied is not a
   capability. `hasMixin` in a test is cheap; the omission is invisible.
2. **Is the verb contributed?** A `cmd/**.yaml` with no
   `commandContributions` entry is dead YAML — verbs reach a giver only
   through that seam.
3. **Is the content in the world?** A seed file is not a database row.
   `SeederManager` is insert-only, so an *edited* seed never reaches an
   already-seeded world.

**The general rule: a seed file is not the world, and an Api call is not a
verb.** When a build's value is player-facing, drive it — boot the server,
query the collection, type the command. Every defect above cost minutes to
find that way and was invisible to 7,300 passing tests.

## ⛔⛔ `here:c` for a room's contents — a bareword in chain position is a KEYWORD FILTER
> **ap** · reach `layer:tests` · guard `judgment` · caught `drive` · live
> **Rule:** Don't use here:c for a room's contents — a bareword chain token is a keyword filter that returns the room; use here:i.

| Don't | Do |
|---|---|
| `query('here:c', { fields: ['displayName'] })` | `query('here:i', …)` |

**`:c` is not an operator.** MQL's descend is `:i` (one level) and `:I`
(the whole subtree) — see [mql-grammar.md § Chain operator](../mql-grammar.md).
A **bareword** in chain position *filters the current set by that
keyword*, so `here:c` asks the room for things whose keyword is `"c"`.

⚠⚠ **And it fails in the worst possible way: it returns the ROOM.** Not
an error, not an empty set — one row, whose `displayName` is the room's
own. So a checkpoint that reads contents and asserts a name against them
is really asserting against a single string, and **it can only ever pass
for words that happen to appear in the room's name.**

⭐ Three wire files carried it. The whiskey vertical's drive used it to
prove its floor was furnished — *"the floor holds the still, the book, the
maltings and the cask"* — and could not have. `avatar-family`'s own
comment even records the result as *"`here:c` is EMPTY"* without drawing
the conclusion. Found 2026-10-06 when the styles drive copied the idiom
and its first checkpoint failed; with `:i` the same checkpoint passed and
confirmed the rows had been right all along. **The query was blind, not
the content.**

⚠ The general shape is worth more than the fix: **a query DSL that
degrades to a plausible non-empty answer is one an assertion cannot
distinguish from a working one.** If a read is the premise of a test,
assert something only the real answer could satisfy — a count, or a name
that is not the container's.

## A test-only capability added to the BACKEND
> **ap** · reach `layer:tests` · guard `judgment` · caught `review` · live
> **Rule:** Don't add a test-gated backend route to grant a capability — split the test, seed the world, or earn it; a seam goes in the harness.

When an e2e needs a capability the game gates — money, an item, a clock
position — the tempting fix is a new backend method plus a route behind
`AUTH_MODE=test`. It is gated, it is honest about being test-only, and it
is **still wrong**, because of what it does to the two things around it.

It corrupts the test: a character handed 20,000 credits against char-gen's
20-credit stipend is no longer exercising the economy, it is skipping it.
And it corrupts the backend: one seam invites the next
(`test-give-item`, `test-set-time`), and the layer that is supposed to do
I/O grows a cheat console one justified addition at a time.

The Hinkley build shipped exactly this — 126 lines across `Application`,
`Backend` and `TestAuthRoutes` so an e2e could buy a 4000-credit lot — and
then removed it.

### BAD (a channel that exists nowhere in the game)

```typescript
// Application.ts — public, test-gated, and reachable by no player
public async fundTestCharacter(userId: string, fundsMinor: number) { … }
// Backend.ts — a pass-through
public async handleTestFunding(userId: string, fundsMinor: number) { … }
// TestAuthRoutes.ts — POST /auth/test-fund
```

### GOOD (arrange the WORLD so the capability is not needed)

```yaml
# config/parcels.yaml — one lot ships already sold.
# The gate is ungated and the cultivation gate reads ZONING, not title,
# so a walk-in-and-plant test needs a lot that IS sold, not one it bought.
- extent: /world/terminus/hinkley-hills/lots/lot-1
  parentParcel: /world/terminus/hinkley-hills
  owner: { kind: group, name: hinkley-hills }
```

**The ladder, in order — take the first rung that works:**

1. **Does the test actually need the capability?** Split it. The half a
   browser uniquely proves (is it *reachable*) is rarely the half that
   needs the gated thing; the other half usually has unit coverage already.
2. **Can the seeded world provide it?** A fixture in content costs nothing
   at runtime and is often better content besides.
3. **Can the test EARN it** through a shipped player path? Slowest, best,
   and the right shape for an integration spec.
4. **Only then** a harness seam — and put it in the harness, not in three
   layers of production code.

**Not a way out:** widening the `eval` sandbox. Its allowlist is five
names, and anything added to reach around a gate in a test is added for
every wizard **in production**.

## A benchmark run from the top of an empty stack
> **ap** · reach `layer:tests` · guard `judgment` · caught `review` · live
> **Rule:** Don't bench a nesting call only at depth 0, on a busy box, or with a debugger attached — sweep depth on an idle, uninspected run.

`ExecutionContextApi.run` pushed a frame with `[...parent, frame]` — an
O(depth) copy. The microbenchmark could not see it, because a
microbenchmark calls from depth 0 and play runs dozens of frames down.
The cost **doubled** between depth 0 and depth 200, and the fix (a
linked list — one allocation per push whatever the depth) made it flat.

Any bench of a call that nests must sweep the nesting. `bench-gate` does.

Its two siblings, both of which cost real time here:

- **A busy machine invents wins and regressions.** A change measured
  8.7 µs against a 4.5 µs baseline — a 2x regression — because a vitest
  run had the other seven cores. `bench-suite` and `bench-gate` both
  refuse to report on a loaded box.
- **An attached debugger changes what you are measuring.** VS Code's
  auto-attach rides in `NODE_OPTIONS`, and an attached inspector makes
  stack capture ~1.6x dearer. Run benches with
  `env -u NODE_OPTIONS -u VSCODE_INSPECTOR_OPTIONS`.

## A Wire Drive That Stands in Placeholder Content (or Carries Its Own Restart)
> **ap** · reach `layer:tests` · guard `lint:wire-content` · caught `commit` · live
> **Rule:** Don't start a wire drive in placeholder localities or spawn its own restart — standIn the testbed, stage state, call restartWorld().

A drive proves a SYSTEM whatever the world holds; the localities are
placeholder and will be replaced (owner, 2026-11-20).

| Don't | Do |
|---|---|
| `Session.open(h, { startLocation: '/world/terminus/…' })`, bank at Terminus's counter, eat a shop's only stock | `standIn(PLAZA, …)` in the test-only scaffold (`/world/testbed`); stage what you consume — `hand`, `fundedAccount`, `standInNpc`, `stage` |
| Assume how the last drive left a door, a trap, a seat | `stage(CELLAR_DOOR, 'setLocked', true)` before relying on it |
| Name a fixture by word where several match (`get notebook`) | name your OWN thing by the id `hand` returned — but never across a re-login (a returning body re-mints what it carries) |
| `spawnSync('…dev-preflight.mjs')` + `bootOwnedWorld()` in a test file | `restartWorld()` — it waits for the shutdown save and returns the `TimedStop` |

Enforced by `lint:wire-content` (a census that only falls; a restart copy is
at zero). See [testing.md § The scaffold](../testing.md).
