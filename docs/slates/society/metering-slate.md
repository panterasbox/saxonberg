# Metering slate — what Make measures, and how a unit of play is shared

> **Status: OPEN** — opened 2026-12-16 (the owner: *"this is not a quick decision"*). ⭐ The provisional meter and the
> raw facts it reads (the play bucket in `labor_events`, kept across the wipe) shipped in build/standing (!890) →
> [standing-ledger.md](../../subsystems/standing-ledger.md); the meter itself is still this conversation.
> **Maturity:** seed · 2026-12-16
> **Due:** before beta — when contributions open and the meter pays more than one person.
> **Left:** everything below.
> **Size:** a design conversation, then whatever it decides

## Why it is parked, and what ships meanwhile

Make is minted at a rate per unit of play, content and code each at their own rate ([labor-standing-slate](./labor-standing-slate.md)
§ 9c, *Make is a rate per unit of play*). **How a unit is shared** among what it touched is the meter — and the owner:
*"this is itself an entire design conversation … how we want to meter things, what we're metering and why and how many
metrics to actually track and what to do when they point to different things. this is a broad discussion that has to
predict the entire future of code and content changes … and also revolves around the ownership model which right now is
all about path addressed resources and what extents you have access to. power of the pen … a lot of ground to cover here
in terms of game theory and politics."*

**At alpha the meter pays one person** — every path, code included, is the founder's until beta opens contributions — so
its split is invisible to everyone else. *Standing — Make and Play* ships a **provisional meter**, marked provisional on
every receipt (as alpha standing is), and records the **raw facts** any later meter could be computed from: which acts
touched which paths and which bound clauses, per player-bucket. The plan's working rule (each piece by how many of the
bucket's acts touched it — presence, never counts) is the provisional one. ✅ *Shipped in build/standing (!890) — Standing
Act Sched. A.4 stamps every draw line `provisional`.*

## The questions — for the conversation

1. **What we meter, and why** — play in a place, use of a thing, a clause run, a release read; what each says about the
   work behind it.
2. **How many metrics** — one composite or several kept apart; what each is for.
3. **When metrics disagree** — which wins, or how they combine; who decides (the law, the Labor House's tuning).
4. **The future** — new kinds of code and content (a pack's capability code, a wiki page, a recipe, a place built at
   runtime, an LLM-assisted row) and whether the meter still credits the right person.
5. **Ownership** — the meter rests on path-addressed resources and extents (*the power of the pen*): who holds a path,
   who wrote it, who maintains it, and how a meter reads those apart.
6. **Game theory and politics** — what each rule rewards building, how it can be farmed, who it favors (incumbents,
   wizards, content authors), and how it moves the Labor House.

## Cross-references

[labor-standing-slate](./labor-standing-slate.md) § 9c · [standing-mint-slate](./standing-mint-slate.md) ·
[attribution-slate](../platform/attribution-slate.md) · [provenance.md](../../subsystems/provenance.md) ·
[access.md](../../subsystems/access.md) · [parcel.md](../../subsystems/parcel.md)
