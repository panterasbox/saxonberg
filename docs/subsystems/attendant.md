# Attendant — the storefront-attention substrate

The universal "walk into a storefront, wait, get attended one at a time"
subsystem. Every service venue (the bar, the bank, the TPA ticket office,
future shops) runs it, configured differently — it is **not** a bank feature;
it is foundational and sits underneath everything. Lives in `lib/attendant/`.
Graduated from the staging design (retired 2026-10-20; in git history).

## The model

An **attention relationship**: a *server* attends *customers* one at a time; the
rest wait in an *order* and are **poked when it's their turn** — never frozen at
a modal "please wait" (the keystone that keeps a universal queue from being
anti-fun; you mill about, you don't stare at a spinner). Being-attended unlocks
a venue-specific **payload verb** (`order` / `deposit` / `buy`). **The subsystem
is the wrapping; the verb is the payload** — bar, bank, ticket office are the
same wrapping around different payloads.

- **`AttendantMixin`** (`lib/attendant/Attendant.ts`) — the capability, hosted
  on a service-point `Thing` fixture (the `BankMixin`/`Menu` precedent: a
  Location's own `commandContributions` don't reach its occupants, so the
  counter is a fixture). Owns the **queue** + the active **leases** + the
  per-venue config. `AttendancePoint` is the bare concrete class; a real venue
  composes the mixin onto its own fixture.
- **`AttendanceEngagement`** (`lib/attendant/AttendanceEngagement.ts`) —
  being-attended as a `SustainedEngagement` occupying the **server's**
  `attention` slot. "One at a time" *falls out of the slot*: a server has one
  attention slot, so it holds exactly one attendance; a second customer waits.
  The customer side is deliberately NOT slot-locked (you're free while you wait
  and while you're briefly served — a MUD, service is async); the exclusive
  resource is the server's attention, and this engagement IS the lease on it.
  Instant venues (attendDurationMs 0 — the bar) never create one: the payload
  runs synchronously, holding no slot.
  - ⭐ The recovery build reuses this exact shape for **`TendingEngagement`**
    (`lib/vitals/TendingEngagement.ts`): a carer's `attention` slot, so a
    carer tends one patient at a time, and the engagement IS the link the
    patient's convalescence reads. See [harm.md § Recovery](./harm.md#recovery--care-buys-rate-the-recovery-build).
- **`Ticket`** — the take-a-number claim (a carried `Thing` stamped with its
  point + number). The functional line-vs-ticket difference is one thing: must
  you stay present to hold your place? A line holds it by presence; a ticket
  holds it as a carried object.

## Config axes (how venues differ on the one substrate)

Authored on the seed, read by the substrate:

- ⚠ **No queue order is authored.** A `discipline` field (`reception` / `line`
  / `take-a-number` / `scrum` / `appointment`) named one here until
  idea-rows (2026-12-05, G1): nothing ever read it — the queue is FIFO and
  presence-held, and the engine branches on `attendDurationMs` and
  `staffingPolicy` — and *discipline* is the skill word everywhere else.
  It and its 43 row lines were deleted; an order returns with its reader
  (a priority skip, a ticket, a scheduled slot).
- **serverPositionKeys** — which employment `Position`s attend (servers =
  on-shift employees, resolved via the employment roster — reuse).
- **staffingPolicy** — `close` (shuttered when unstaffed; the card still works
  elsewhere, never a lockout) or `self-service` (a bounded machine, no human).
- **attendDurationMs** — 0 = instant (a soda) / a real dwell (a loan talk).
- **skin** — the diegetic strings (the poke, the eviction nudges): the anti-grief
  *is* the characterization. ⭐ Three more keys are the counter's own voice
  — one vocabulary (alpha-places D15 + eternal-city D3, joined at the !861
  merge): `sale`, said before a sale's outcome, `served`, after it, and
  `tradeOnly`, a trade-only counter's refusal — *The register rings. You
  buy … There you go, neighbor.* No default: an unset key says nothing
  (except `tradeOnly`, which a trade-only row must write). The shelf says
  `sale` in its line, `Stock.sell` adds `served`; the bank verbs print
  `sale` / `served` around theirs (`BankCounter` attends for it). See
  [retail.md](./retail.md).

## The two anti-grief guards (completeness requirements, not options)

Handing players an exclusive or shared resource in a multiplayer world is
inherently griefable; each pattern has its standard guard (the
`anti-grief-resource-guards` memory). The substrate ships **with** them.

- **Exclusive resource → a LEASE** (`AttendantLogic`, `api/attendant.ts` +
  `platform/idea/api/AttendantLogic.ts`). You hold the server's attention only while
  *actively using it*. **Recency** is a real-time stamp on the lease, bumped by
  every service act (`bumpLease`); a **lazy real-time sweep** (`ScheduleApi.recurring`,
  mirroring `ResidencyLogic.installEvictionSweep` — griefing is a real-time act,
  so the watchdog is real-time, not game-time) finds stale leases and **aborts**
  them (`service-idle` `AbortReason`) → the holder is bumped, the next customer
  pulled up. **Default-evict** — the griefer gets no veto; the venue configures
  the timeout, never *whether*. A service act resets the counter, so a
  *legit-slow* customer (thinking, typing) is distinguished from an *idle
  griefer*. **Linkdead = instant release** (subscribe `PlayerDisconnected`).
  `attendant.lease.*` / `attendant.queue.*` AppSettings.
- **Common-pool resource → a QUOTA** — the sibling guard, first worked at the
  bank till (a per-account cash-withdrawal cap; see [banking.md](./banking.md)).
  Per-actor only, never collective (a bank run is a feature).

Not lifted into a shared primitive yet — Attendant owns its lease, built clean
to lift later.

## The pieces, in Stuff terms

**The venue's behavior lives on the mixin, not in an Api.** The point owns its
queue and leases, so it owns the verbs over them: `AttendantMixin.requestAttention`
(grant a lease on a free server / queue / instant / closed / self-service),
`release`, `bumpLease`, `serveNext`, `leaveQueue`, `evictIdleLeases`,
`dropCustomer`, plus its own `resolveServer` (roster → present, on-shift,
attention-free). A controller calls `point.requestAttention(key)` directly —
it's the venue's behavior, not an Api's, and there's no privilege gate to route
through (an early design assumed one, but the queue/lease state is transient
in-memory order, not persisted or economic — the real guards are the sweep and
the till/quota). `Mixins.Attendant` / `MixinApi.isAttendant`.

The **one genuinely Api-shaped piece** is `AttendantLogic` (`/platform/idea/api/attendant`,
behind the thin `AttendantApi`): a process-level **background service** — the
real-time idle-eviction sweep (a retained `ScheduleApi.recurring` handle) + the
`PlayerDisconnected` subscription + the `boot` seam. It's the ResidencyLogic
shape: the engine drives cadence and **informs** each point (`point.evictIdleLeases(now, threshold)`
/ `point.dropCustomer(key)`); the **point decides**. ⭐ It informs only the
points somebody is at: `AttendantLogic.LEASED` (sweep-2 K5) is a tracked index —
key `''` holds every point with a live lease or a queue, `cust:<identity>` the
points one customer holds a place at — kept current by the point itself, whose every
write of its queue or leases reports it (`TrackedApi.touch`; `lint:set-scans`
fails a writer that does not). The 15 s sweep reads the busy points, a
disconnect reads that customer's, and neither walks every counter in the
world ([tracked-collections.md](./tracked-collections.md)). Booted after employment
(server resolution reads on-shift state).

## Instances

- **The bar** (`/world/lounge/thing/bar-counter`) — zero-wait: you don't queue
  at a bar, the bartender gets to you. `OrderController` consults the point
  before serving; instant, so behaviorally unchanged — it runs the substrate and
  earns the lease.
- **A branch of machines** (Goodkin's on Market Street) — a `BankCounter`
  that attends (`staffingPolicy: self-service`) so its row can carry a voice.
- **The Goodkin bank** — reception; its being-attended for enrollment reuses the
  `DialogueConversation` engagement (the officer *receives* you), while quick
  service (a plain deposit) is instant. See [banking.md](./banking.md).
- **The TPA ticket office** — a formal counter (retrofit deferred; identical in
  shape to the bar).
- **A rented market stall** (terminus `market/thing/stall`) — a `Stock`
  minted per renter with no authored `businessPath`; `stall rent` binds it
  with `setBusinessPath(<the renter's house>)` the moment it is minted, so
  the closed sign (`Business.isClosed` → `requestAttention` answers
  `closed`, `buy` refuses `unattended`) reaches a stall whose keeper has
  gone absent. See [credit.md](./credit.md) and
  [employment.md](./employment.md).

## Deferred seams (named)

The fairness-cap-under-contention (active-hogging beyond idle + re-queue-to-back);
appointment/scheduling beyond FIFO + ticket; the full take-a-number "now serving"
dynamic-Detail board + ticket idle-expiry wiring; the lifted shared
exclusive-lease primitive; player-run/player-staffed points; a client
queue-position card; the self-service machine's cash ops.

## ⭐ The supply-side twin exists now

`AttendantMixin.resolveServer` answers *who is free to attend a queue* — the
**demand** side, scoped to one storefront point. Its supply-side twin landed
with the agent-coordination build: `Organization.callFor` answers *who among
the able is called*, over a candidate set the caller filters, by a rule the
house authors (`call: regulars | rota`). Same shape, opposite question; see
[employment.md](./employment.md) § The call. The two have not been unified
and should not be until a third consumer asks for it.

## A service point is a counter (food-and-drink R22)

`AttendancePoint` takes things on it (`PlacingMixin`): `put glass on bar`. An NPC done with a drink at one puts the glass
there by the same `put`, and the room reads `put`'s own line (`Patron.clearAway`); it drops it only where there is no counter. What lies on it is
still loose in the room, so the bussing beat finds it.

