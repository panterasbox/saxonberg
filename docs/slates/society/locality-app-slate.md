# The locality app — one app per place, published by its government

> **Maturity:** sketched · 2026-12-04 (from the court build's review, MR !774)

> **Status: UNBUILT** — the substrate ships: apps on the person's line and the
> store ([exchange.md](../../subsystems/exchange.md)), app classes that make a
> service rows (`BankApp`, `PowerApp` — the power-utility build), one verb from
> more than one source ([command-routing.md](../../subsystems/command-routing.md)
> § Affordance attribution), the Compact's membership verbs on the person
> (`CitizenMixin`, the court build), and locality jurisdiction
> ([civics.md](../../subsystems/civics.md)).
> **Left:** the convention itself; a kernel app class a city publishes; the
> per-source reach of a verb a city app lends; how a player learns a city has
> an app; how Terminus Power's shipped app sits beside the city's.
> **Size:** a build

## The question

The owner, reviewing where the court's verbs live (2026-12-04):

> *"If I were mayor of Terminus or something, if I published an app for the
> city, your energy needs would be there, since it's the city in the end that
> decides what power company gets the contract for the city. … As a player
> it's very easy to see like 'Terminus app is installed for all the things I
> need to do in Terminus', rather than each utility having their own app and
> me having to remember which localities contract with which utility
> companies. … It's the app store, so what we decide doesn't have to be agreed
> to by everyone; anyone can put an app in the app store. But I do think we're
> establishing some conventions for other people to follow, so players can
> have a predictable experience that conforms to their expectations from other
> games like this."*

So this slate sets a **convention**, the grain an author follows by default,
not a law. The store stays open.

## The convention

**One app per locality, published by its government.** The Terminus app is
the mayor's. Everything you do *as someone in Terminus* lives there:

- the city's **court** and **government** (the fiction's courts — see
  [courts-slate](./courts-slate.md));
- the **utilities the city has contracted**: power today, water later;
- anything else the city runs, later: transit, permits, the library.

The player's rule of thumb: *I'm doing something in Terminus, so I use the
Terminus app.* Nobody has to know which company a city contracts with.

**The city decides what is in its app, and that is the point.** The city
chooses its power company, so the city's app carries that company's power.
When Terminus re-contracts, the app changes under the player and they do
nothing. It is also the *power is the pen* rule made visible: the city app is
the mayor's pen, and what the city has contracted is right there in it.

**A company may still publish its own app.** The store is open. A utility
that serves several cities can offer one app for customers who want all their
meters in one place. It is an alternative, never the only path; the city's app
is the main door.

## Two layers, kept apart

| layer | whose | verbs come from | needs an app? |
|---|---|---|---|
| **the realm** (the Compact, out of fiction) | every account, through its Compact character | `CitizenMixin` on the person: `court`, `office`, `committee`, `mod`, `conduct`, `government` | **never**: membership holds in a cell, at the sign-in screen, in any epoch, and an accused player must never be stranded |
| **a locality** (the fiction) | its government | the locality app, a row a city publishes | yes: the app is how the city's services reach you remotely |

The realm's verbs on `CitizenMixin` and a city app lending the same verb do
not conflict. One verb can have more than one source.

## The mechanics

- **One word per verb, whatever lends it.** `court`, `power` and
  `government` are the same verbs from the city app as from anywhere else.
  There is no `terminus court …`: that is three words deep, which the command
  doctrine rules out.
- **The source decides the reach.** The same `power` reaches premises in
  Terminus when the Terminus app lends it, and every meter a company serves
  when that company's own app lends it. Affordance attribution already records
  the source of every binding; the controller asks the source.
- **`--at <locality>` picks one when there are several**, defaulting to the
  jurisdiction you stand in. `power --at` already works this way, and the
  courts' `court --at terminus` would match (courts-slate).
- **Case numbers, meters and the like are unique on their own**, so acting on
  one never needs a jurisdiction (`court plead 7`).
- **Standing there counts.** In person (at the courthouse, at your premises),
  a city's service reaches you without its app. The app is for reaching it from
  elsewhere.

## For authors

Still rows. A city publishes one app row on a kernel class, naming what it
provides: its court, its government, the contracts it holds. A company serving
several cities is named in each city's app and may publish its own optional
app. A second city needs no new verb and no new code.

## Lens pass

1. **Pedagogy:** the municipal franchise. A city contracts a utility; who
   chose your provider is visible in one place. *Grain.*
2. **Expression:** a city is rows; a company is rows; the convention is a
   default an author may ignore. *Grain.*
3a. **Immersion:** the city's app is a thing in the world (on your line, from
   the store), not a menu of the game.
3b. **Participation:** whoever holds the city's pen decides what its app
   carries, so a contract change is something a player sees happen.
4. **Values:** the store stays open: no app is required except none for the
   realm. *Invariant:* the realm's membership never depends on an app.
5. **Continuity:** the app lives on the character's line, not a device, so it
   survives the carrier changing. ⚠ An epoch with no tuner at all (Muscle,
   Draft) needs the in-person path to carry everything; this is a gap to check
   in the build.
6. **Economy:** free from the city (a public service) by default; a company's
   own app may charge. Who pays to publish is the store's existing answer.
7. **Governance:** the app's contents are the mayor's to decide, which makes
   the contract the city signed legible to every resident.

## Open

- **One app or a bundle?** Is each service a feature of the city's one app,
  or a separate app the city bundles? (The power-utility build shipped Terminus
  Power as its own app.)
- **Discovery.** How a player learns a city has an app: teach once, at first
  arrival, never nag (teach-once doctrine).
- **The shipped Terminus Power app.** Under this convention it becomes the
  optional cross-city app, and the Terminus app the main door for power in
  Terminus. Nothing shipped breaks; the city app is additive.
- **A player in two cities' apps at once:** the default `--at` is where you
  stand; elsewhere, the reads list each locality.

## Reuse ledger for the plan

| need | already does it | reuse or generalize |
|---|---|---|
| an app on the person's line, bought or free from the store | the Exchange: `App`, the line, the store listing | reuse |
| a service as rows on a kernel class | `BankApp`, `PowerApp` (`/platform/idea/PowerApp`; Terminus Power is one row) | generalize: a city app lends several services' verbs |
| one verb from several sources, the source deciding | affordance attribution (`RecencyEntry.source`) | reuse |
| the verb on the person, the app as what it looks for | comms: `CommsMixin`, the Messages app | the precedent for the realm/locality split |
| the realm's membership verbs | `CitizenMixin` (the court build) | reuse: the city app never replaces it |
| which locality you stand in | locality jurisdiction, derived on read (civics.md) | reuse as `--at`'s default |
| one of several, by option | `power --at` | reuse the word |

## Cross-references

- [courts-slate](./courts-slate.md): the fiction's courts, `court --at`
- [exchange.md](../../subsystems/exchange.md),
  [aether-devices.md](../../subsystems/aether-devices.md),
  [civics.md](../../subsystems/civics.md),
  [energy.md](../../subsystems/energy.md)
- [court.md](../../subsystems/court.md): the realm's court on `CitizenMixin`
