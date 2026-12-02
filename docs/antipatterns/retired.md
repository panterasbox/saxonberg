# Antipatterns — Retired

Rules whose pattern is gone from the code, kept as the history of why. Not to be read for work. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## ⛔ RETIRED 2026-10-01 — `onCreate` composed OUTSIDE a layer with its own hook
> **ap** · reach `layer:lib` · guard `judgment` · caught `drive` · retired
> **Rule:** Don't compose a hook marker mid-stack that fails to chain super — Stuff.onCreate is now a root terminal; just call super.

**This antipattern is now UNWRITEABLE, and the entry stays because the
failure it describes is the best argument in the repo for a terminal on
the root class.**

The mixin's `onCreate` was a terminal no-op that **never called
`super`**, so everything composed inside it was silently dead. The marker
existed only to mark a class as supporting the hook
(`MixinApi.isPostRegistration`); every real layer chained
`Base.prototype.postRegister`, so the chain ran outer → inner and stopped
at the first override that did not chain. Put the marker in the middle of
a stack and it was that override.

```ts
// WRONG — Bonded.postRegister never ran on a live animal
PersistableMixin(BehavedMixin(PostRegistrationMixin(BondedMixin(Status(...)))))
```

**What it cost (pets build, 2026-09-17).** `KeptAnimal` shipped with the
marker between `Behaved` and `Bonded`. `Bonded.postRegister` seeds the
animal's home and warms its species; **neither ever happened on a live
animal** — the `homes` brain had nowhere to go and every species dial
read as absent. Nothing could see it: every unit test called
`Bonded.onCreate` on a fixture that composed no marker above it, and
every live assertion was refusal-shaped, so `no-hand-rung` was what a
correct refusal looked like too. Found by DRIVING — `offer` to a cat
whose species declares `hand`.

⭐⭐ **How it was fixed, and why that is the general lesson.** Not by a
lint, not by a composition rule, and not by the census of eleven other
stacks this entry used to recommend: **by putting the hook on the root as
a terminal no-op and making the pipeline's dispatch unconditional.**
`Stuff.onCreate` has no layer to shadow and no marker to misplace, so
there is nothing left to get wrong except forgetting `super` in your own
override. See § *Cast-Chain to `super` for an Optional Inherited Method*.

⚠ A rule that tells authors to compose carefully is weaker than a shape
in which careless composition cannot fail. The eleven-stack census was
the right next step under the old shape and became unnecessary under the
new one — which is usually the sign that the shape was the problem.

## Controllers — don't switch-default on unknown subcommand
> **ap** · reach `layer:controller` · guard `lint:multi-act` · caught `commit` · retired
> **Rule:** Don't add a default: unknown-subcommand branch — the dispatcher rejects typos; each subcommand names its own controller.

⭐ **Since controllers-are-io (2026-11) a subcommand names its OWN
controller** (`controller:` on the subcommand in the view, over a shared
`<Noun>ControllerBase`) — `house appoint` → `HouseAppointController`,
`wiki edit` → `WikiEditController`. A new subcommanded verb does not
switch on `model.subcommand` at all — and since controller-liquidity
W7 none does: `lint:multi-act`'s `subcommand` arm is a hard 0. The rule
below is kept for the history of why.

A subcommanded controller's `execute()` should NOT have a
`default:` case in its subcommand `switch` that emits
`controller-rejected { reason: 'unknown-subcommand' }`. The
dispatcher already handles this path: `CommandApi.assemble`
returns `error: 'unknown-subcommand'` when the player typed a
subcommand the YAML doesn't declare, and `CommandGiver._runChain`
emits `command-rejected { reason: 'unknown-subcommand' }` with a
"valid: …" detail BEFORE the controller is cloned.

```ts
// NOT ALLOWED — dead defensive branch
switch (model.subcommand) {
  case 'list': return this.list(…);
  case 'set':  return this.set(…);
  default:
    return this.fail(ctx, `unknown subcommand: ${model.subcommand}`,
                     'unknown-subcommand');
}

// CORRECT — only declared subcommands need branches
switch (model.subcommand) {
  case 'list': return this.list(…);
  case 'set':  return this.set(…);
}
```

The bare-verb case (`model.subcommand === undefined` when the
player typed just the verb) is a different signal: the
controller chooses whether to pick a default ("settings list" as
the default for bare `settings`) or fail. That decision is
content; only the controller knows. The `default:` branch above
is for *typos*, and the framework owns that.
