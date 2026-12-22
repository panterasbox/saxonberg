# Delegation slate — liquid delegation on the floor

> **Status: PARTIAL** — designed 2026-12-16, in the *Standing — Make and Play* requirements conversation (the owner: *"we also
> need to set up liquid delegation … before alpha"*; *"yes to all of it"*); ⭐ the whole model below shipped in
> build/standing (!890) — `bill delegate`/`--clear`/`bill delegates`, chains, the cap scaled evenly, Votes Act art. 5 → [floor.md](../../subsystems/floor.md)
> **Maturity:** built · 2026-12-17
> **Left:** bill types, so a delegation can narrow to some bills only (later — the owner)
> **Size:** a tail (bill types, when they exist)

What was on record: [cooperative-slate](./cooperative-slate.md) (*fluid delegation* — delegate on one matter, vote directly
on another, revoke in a keystroke; the two dangers, **super-hubs** and **coercion**; the 2026-07-31 correction —
*delegation relieves you of attention, not of presence*); [influence.md](../../subsystems/influence.md) lists it deferred.
Nothing in code or law *(then — now Votes Act art. 5 and the floor)*.

## The model **[DECIDED — the owner]**

> ✅ **Shipped in build/standing (!890), 2026-12-17** → [floor.md](../../subsystems/floor.md). Only bill types remain.

**You delegate your position, never your standing.** On every bill where you hold no position of your own, your
delegate's position is yours — weighed by **your** standing. Your own `bill support` / `oppose` / `recuse` always
overrides it on that bill; `bill drop` hands that bill back to your delegate.

```
> bill delegate mara labor
In the Labor House, bills where you hold no position follow Mara's.
> bill 12
…  Labor House   yea 340 · nay 120 by standing · 9–3 by head
     Mara (yea) carries 5 delegations: Wren, Juno, …
> bill delegate --clear labor
```

| | ruling |
|---|---|
| **syntax** | `bill delegate <who> [<house>…] [--in <body>]` (no house: all three) · `bill delegate --clear [<house>…]` · `bill delegates` — whom you follow, who follows you |
| **granularity** | **per house, per body** — Labor may follow one person, Consumer another. ⏳ **Bill types** — narrowing a delegation to certain bills — come later (the owner) |
| **chains** | **liquid** — if Mara delegates to Kestrel, your position follows Kestrel's through her; a cycle is ignored; the count shows the chain |
| **the head test** | each delegator is a head — a delegate carrying five counts five heads, by the delegators' own standing |
| **the cap** | a delegate carries at most **10%** of a house's standing through delegation — a **legal parameter**; ⭐ past it, **every delegation is scaled down evenly** (each delegator counts for the same fraction — nobody's voice depends on when they clicked; owner, 2026-12-16) |
| **public** | who carries whose delegation is shown on every bill — positions are already public by name, and a delegate exercises power (lens 7) |
| **conviction** | a followed position builds weight from the later of the delegate's position and the delegation — you never inherit time you were not following |
| **recusal** | a delegate's recusal is their own; their delegators fall back to no position on that bill, not to recusal |
| **presence** | standing fades as ever, so an absent delegator's weight fades with them — **no re-affirmation** step (lens 2: no new chore) |
| **elections** | **never delegated** — choosing a Speaker or a Prime Minister is your own ballot |
| **the Prime Minister** | a PM's delegation is a position taken — it costs the veto on that bill, as `support` does |

## The law

A **Votes Act article** — delegation, the cap, delegated heads — entrenched as the double majority is (constitution
III.4: part of how a house counts). The cap is a legal parameter in its schedule.

## Altitude

Position-not-standing, own position overrides, elections never delegated, a public graph — **invariant**; the cap —
**legal parameter**; per-house granularity — **grain** until bill types arrive.
