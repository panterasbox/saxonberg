# Antipatterns — Layer: what players see

Read when composing MML, prose, a presentation or perception output. Highest priority first. Each entry's fields and the organizing principle: [antipatterns.md](../antipatterns.md).

## Naming a referent's KIND at an emitter that cannot know it
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't tag a person Mml.player/npc/thing at a generic emitter — use Mml.actor so kind resolves per viewer (lists of what is here too).

`<player>` asserts a real human is behind a figure; `<npc>` asserts
none is; `<thing>` asserts it is not a person at all. All three are
identity claims the composer makes **on the server's authority** — and
an ordinary emitter holds a `giver` or a `target` and has no way to
answer.

Worse, the answer is **not constant per object**. A disguised player is
a player to one viewer and a hooded stranger to another, and
player-ness is the single fact a disguise exists to hide.

`Mml.actor` is the face for this: the emitter says *a person acting*
and stops; `target.kindFor(viewer)` resolves
`player | npc | thing` at `toString(viewer)`, beside the naming step,
because it is the same question asked about kind instead of name.

⚠ **Any list of "what is here" is included**, and this is the half that
gets missed: room contents hold people. `look` splits organisms out to
the occupant formatter and so is already right; the **sense** verbs do
not. Surface-resting lists (someone sits on a stool) and search results
(what a search turns up is very often a hiding person) are the same.
Only a definitionally-object list — inventory — stays `Mml.thing`.

### BAD

```ts
// The emitter guessing. Wrong for every NPC that runs a command,
// and it OUTS a disguised player to the room.
MessageApi.scene(giver).toPeers(
  Mml.compose`${Mml.player(giver)} takes ${Mml.thing(item)}.`
).send();

// A contents run that renders Dave `<thing>`.
const list = Mml.list(topLevel.map((item) => Mml.thing(item)));
```

### GOOD

```ts
MessageApi.scene(giver).toPeers(
  Mml.compose`${Mml.actor(giver)} takes ${Mml.thing(item)}.`
).send();

// Resolves per item: people get player/npc, objects still get thing.
const list = Mml.list(topLevel.map((item) => Mml.actor(item)));
```

Reach for `Mml.player` / `npc` / `thing` **only where the emitter knows
something the world does not** — the puppeteer behind a possessed
corpse, an illusion that should read as a person. Those are the cases
the framework must not guess at, and they stay explicit.

⚠ The same shape had been wrong for years and was invisible: it was
`<item>` vs `<name>`, two tags that asserted nothing, so two emitters
could disagree about the same object in the same room and nobody could
tell. **Giving a tag meaning is what makes its misuse findable** — the
divergence surfaced within minutes of a live drive once the tags said
something.

---

## A display surface reading a ledger's neutral-zero accessor
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't display a figure from a `?? 0` scoring read — add an absence-preserving companion read and omit unmeasured values.

**Don't** render a figure from a read that collapses *measured and found
neutral* into *never measured*. A `?? 0` at the bottom of a cached read
is right for the caller about to do arithmetic and a fabricated answer
for the caller about to show the number.

### BAD

```ts
// Avatar's `renown` subscribable field.
read: (stuff, viewer) => {
  const key = standingSubject(stuff, viewer);
  if (!key) return undefined;
  // `renownOf` ends in `cached().get(key) ?? 0`, so a character whose
  // standing was NEVER COMPUTED is indistinguishable on the wire from
  // one measured at exactly zero. The client shows a confident `0`
  // for a figure nobody ever derived.
  return { value: RenownApi.renownOf(key) };
},
```

### GOOD

```ts
read: (stuff, viewer) => {
  const key = standingSubject(stuff, viewer);
  if (!key) return undefined;
  const value = RenownApi.measuredRenownOf(key);
  // `undefined` -> `projectFields` omits the key entirely, and the
  // client renders the honest not-measured state with a reason. A
  // `{value: 0}` that DOES arrive now genuinely means zero.
  if (value === undefined) return undefined;
  return { value };
},
```

**The rule: the scoring read and the display read are two methods.**
`renownOf` for arithmetic (a missing scope contributing nothing really
is zero); `measuredRenownOf` for anything a player will look at.

⭐ **Add the absence-preserving companion; do not change the existing
accessor.** All five of `renownOf`'s callers genuinely want a number
(`Band.fromScalar`, a `Math.max(0, …)` clamp, a report), so pushing the
`undefined` outward would only reproduce the same `?? 0` collapse in
each of them, further from the data. The companion is additive and the
existing contract is untouched.

⚠ The tell that this is worth fixing at the source rather than at the
consumer: **the information already exists and is being discarded one
line before it leaves.** `DerivedStandingCache.get()` returns
`undefined` on a miss and every other folded figure honours that —
`projectFields` omits an `undefined` field precisely so a client shows
*no value* rather than a zero. A consumer-side policy ("render 0 as
empty") would have been picking which of two meanings to be wrong
about, and would have made a genuinely-zero standing unrenderable
forever.

Generalizes past renown: any `cached().get(k) ?? <neutral>` accessor
with a display consumer wants the same split. See
[renown.md](../subsystems/renown.md) and
[mql-subscription.md](../subsystems/mql-subscription.md) § Ledger-derived
fields.

## An optional figure interpolated into player-visible prose
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't interpolate an optional figure into prose — drop its whole segment when absent; grep `${` after widening a display type.

**Don't** widen a display field to optional and leave a template
literal reading it. `${undefined}` is the string `"undefined"`, and
TypeScript raises nothing — interpolation accepts every type by design.
The absence you were careful to preserve at the source becomes a word
in the player's output, at the exact seam that was supposed to protect
them from it.

### BAD

```ts
// `ProfileDigest.influence.make` had just been widened to `make?`,
// because Make is account-level and an unresolvable account yields no
// figure. Every read site was checked. This one type-checks anyway.
lines.push(
  Mml.escape(
    `Play: ${d.influence.play} · Make: ${d.influence.make} · Renown: ${
      d.renown ?? 'dormant'
    }`
  )
);
// Player sees: "Play: rising · Make: undefined · Renown: dormant"
```

### GOOD

```ts
// Build the segments, drop the absent one, then join. An absent figure
// omits its whole segment — it never becomes a word.
const parts = [
  `Play: ${d.influence.play}`,
  ...(d.influence.make ? [`Make: ${d.influence.make}`] : []),
  `Renown: ${d.renown ?? 'dormant'}`,
];
lines.push(Mml.escape(parts.join(' · ')));
```

**The rule: an optional in prose is a segment, not a slot.** A
`?? 'unknown'` default is the *other* wrong answer for a figure — it
states a measurement that was never taken. Either omit the segment, or
say in words why it is absent (`StandingController` does the latter,
because a verb the player explicitly asked for should not silently
answer less than it was asked).

⚠ **The tell that this class of bug is coming: you widened a type and
the compiler said nothing.** Narrowing a type surfaces every consumer;
widening one to optional surfaces only the consumers that *destructure
or compare*. String interpolation, `String()`, logging and JSX children
all accept `undefined` silently. After widening a display field, grep
its name for `${` rather than trusting the build.

⭐ Found by **driving the client**, not by the suite: eleven green
tests covered the roll-up and none of them read the rendered line. See
[influence.md](../subsystems/influence.md) § `standingForHost`.

## A line composed into a CARDED body — true on the wire, invisible in the client
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't compose extra lines into a carded body (look's room) — the card re-derives from fields; send the line as its own scene.

⭐⭐ **`look`'s room body is handed to the card and then suppressed from
the transcript. The card re-derives its content from the subject's
FIELDS, so anything a controller *composed* into that body reaches the
wire and reaches no player.**

```ts
// WRONG — the line is real on the wire and gone in a browser
body = Mml.compose`${body}\n${derivedLine}`;
const opened = CardApi.open(context, 'subject', { prose: body, … });
if (opened) scene.meta({ carded: opened });   // ← client shows the card instead
scene.toSelf(body).send();
```

```ts
// RIGHT — a line that is not a FIELD of the subject rides its own scene
scene.toSelf(body).send();                    // the carded room body
MessageApi.scene(actor).topic('sense.survey')
  .toSelf(Mml.compose`A notice here: ${line}`).send();   // uncarded, kept
```

⚠⚠ **Neither test tier can see this.** A controller test captures the
`toSelf` body; a wire test asserts the envelope. Both read the wire. The
trades-and-labor build's help-wanted sign passed nine unit tests and a
14/14 wire drive and rendered nothing in a browser; a DOM search for
`HELP WANTED` came back empty while `job apply` in the same room refused with
both numbers, proving the read was fine and only the render was missing.

⭐ It also reads better split: a card on a wall is something you NOTICE,
not part of the room's own description.

⚠ **The floor-puddle summary has the same bug and still has it** —
`BulkableApi.floorPuddleSummary` is composed into the room body, so no
browser player has ever seen a puddle. The general answer (a card that
renders the prose it was handed) is
[carded-prose-slate](../slates/client/carded-prose-slate.md).

## A dynamic detail guarded on `senseOrParent !== undefined`
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't guard a dynamic getDetail on senseOrParent === undefined — getDetailFor passes 'vision'; treat undefined or vision as visual.

**Wrong** — the live line never renders, and the test that would have
caught it does not exist because the seam looks obvious:

```ts
override getDetail(id, senseOrParent?, parent?): string | null {
  const base = super.getDetail(id, senseOrParent as SenseChannel, parent);
  if (id !== 'tower' || senseOrParent !== undefined) return base;   // ⚠
  return `${base} ${this.liveReading()}`;
}
```

**Right** — treat the default sense as the visual read:

```ts
const visual = senseOrParent === undefined || senseOrParent === 'vision';
if (id !== 'tower' || !visual) return base;
```

⭐ **Why.** `look <detail>` does not call `getDetail(id)`. It calls
`host.getDetailFor(viewer, dotted)`, and `getDetailFor`'s signature is
`(viewer, id, sense: SenseChannel = 'vision', parent?)` — so by the time
the override sees it, `senseOrParent` is the string `'vision'`, never
`undefined`. The guard is always true, the early return always fires,
and the player reads the static text forever.

⚠⚠ **It shipped this way.** `Crossing.getDetail` is the codebase's one
dynamic-detail precedent — the University Avenue clock tower's live
reading — and it has carried this guard since it landed, so `look tower`
has never shown the time. It was found only because the envelope build
wrote a street-lamp detail *from that file* and a wire drive asserted
the prose; both were fixed together (2026-09-24).

The general lesson is the one `docs/testing.md` keeps making: **a seam
whose only consumer is prose needs a drive.** No unit test failed here
— the mixin's own suite calls `getDetail(id)` directly and passes — and
no type error was possible, because `undefined` is a legal value of the
parameter. Only somebody typing the verb could tell.

## `your <thing>` when the rule is REACH, not carry
> **ap** · reach `layer:messaging` · guard `judgment` · caught `drive` · live
> **Rule:** Don't write "your <thing>" when the rule is reach — presentation already has an article; say only what the mechanism checks.

**The shape.** Prose says *"with your X"* about something the actor only
needs to have **in reach**. Two defects for the price of one:

1. **Grammar** — `getPresentation()` already carries an article, so
   `` `with your ${tool.getPresentation()}` `` renders *"with your a
   brass photometer"*. The reading ladder shipped eleven lines of this in
   a single `readings` listing.
2. ⭐ **Truth** — the possessive asserts ownership the mechanism never
   required. The Duncan Hall instrument case is the proof: the dials sit
   on a table, belong to nobody, and every rung they open said *your*.

**The fix.** `` `with ${tool.getPresentation()}` `` — the presentation
form is already a complete noun phrase. If you want to say the actor has
it, say something the mechanism actually checks.

⚠ Neither half is visible to a wire assertion, which matches a substring
and is blind to the rest of the sentence. **Read the words.**

## Display Names — Use `Stuff.getPresentation()`
> **ap** · reach `layer:messaging` · guard `judgment` · caught `review` · live
> **Rule:** Don't hand-roll name fallbacks or put MML in getPresentation — call getPresentation(); decorate via getPresentationMml.

Ad-hoc `getObjectName()` helpers that duck-type through `fullName` /
`name` / `shortDescription` are **not allowed**. Self-presentation is
a method every `Stuff` answers:

```typescript
// CORRECT — single source of truth for human-readable names
const name = obj.getPresentation();

// NOT ALLOWED — ad-hoc fallback chains in controllers/API code
function getObjectName(obj: any): string {
  if (typeof obj.fullName === 'string') return obj.fullName;
  if (typeof obj.name === 'string') return obj.name;
  if (typeof obj.shortDescription === 'string') return obj.shortDescription;
  return 'something';
}
```

`Stuff.getPresentation()` uses `MixinApi.isNamed()` / `isVisible()`
internally (not duck typing) and falls back in this order:

1. `NamedMixin.name`
2. `VisibleMixin.shortDescription`
3. Baked-in `'something'` default

For a `Stackable` stack the count folds in as an affix (`"30 coins"`).
The method ALWAYS returns a string; there is no caller-supplied
fallback. It is **viewer-blind** — the shared baseline. The
viewer-aware naming step (recognition / identification) composes on
top of it; see `docs/subsystems/belief.md`.
`getPresentation()` is left **shadowable** (not `@Final`) so masking /
disguise effects can override the rendered identity via a method
shadow.

**To *decorate* a name as MML (color it, mark it), do NOT put markup in
`getShortDescription()` / `getPresentation()`.** Those return a plain
string consumed in ~100 non-prose places (logs, `context.note`, escaping
`Mml.compose` interpolations, MQL scalars) — MML there renders as literal
or double-escaped tags. The name's markup home is the `Mml`-fragment
sibling **`Stuff.getPresentationMml(label)`**: `Mml.ref` composes it for
every identity tag; the default returns `null` (the plain escaped
fragment), and an override returns a richer fragment (e.g.
`Mml.color(statusColor, label)`). See
[messaging.md](../subsystems/messaging.md) and the `TpaTerminal`
status-light tint.

### Rule of thumb

- **Movement operations** (pick up, drop, teleport): use `ContainmentApi.move()`
- **Locomotion** (walk, climb, swim, fly, ride, drive): a body going
  under its own power is the act, `LocomotionApi.go(body, exit, mode?)`
  (mode defaults to the body's own); a body something ELSE moves through
  a way (a rider, a thrown body, the water) is the bare crossing,
  `mobile.traverse(exit, mode?, { cause, by } | { silent })`. Read the
  returned guard. Don't pre-gate the act, wrap it in `engageAround`, or
  `setEngagedMode` around it — the act does all three.
- **Container access** (get contents): narrow with
  `MixinApi.isContainer(obj)` and call `obj.getContents()` directly
- **Narrow and call**: use `MixinApi.isX(obj)` type predicates
- **Introspection only**: use `MixinApi.hasMixin(ctor, Mixins.X)`
- **Display text** (names/descriptions): use `Stuff.getPresentation()`
