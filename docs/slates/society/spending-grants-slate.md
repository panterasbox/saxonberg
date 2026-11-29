# Spending grants slate — one character spending for another

> **Status: DESIGNED** — held 2026-11-29 with the owner, out of the market run's design
> ([eternal-city-slate](../world/eternal-city-slate.md) § *The market run*). Nothing is built.
> **Left:** the grant (from · to · cap · until · where) on the wallet app · `wallet grant` /
> `wallet revoke` · the holder marked on the owner's statement · the named-holder phone credential ·
> the bearer card printed at a bank branch · the trade-only check that reads a grant's account
> **Size:** a feature build

Related: [banking.md](../../subsystems/banking.md) (`issueCard(accountId, capMinor, holder?)`, the
per-credential `spendCap`, `wallet use house`) · [credential.md](../../subsystems/credential.md) (a
card is a presentation, never the source of truth) · [aether-devices.md](../../subsystems/aether-devices.md)
(the wallet app; *apps live on the account*) · [employment.md](../../subsystems/employment.md)
(`purchases: true`, the house card at hire) · [credit-slate](./credit-slate.md) § *The charge account*.

## 0. The ask **[DECIDED — the owner]**

The market run needed the bar to pay Market Street through the player it sends. Of petty cash, a
company card and a real tab, the card won — and the owner generalized it: *"I think we'd want to make
sure any character-to-character transaction can work this way so players can do things on behalf of
other players. the physical card is fine and I think we do want that as content but more realistically
players use their phones for everything. so we need apps for this if we dont have them already."*
Rulings — *"yes to all three"*.

## 1. What ships

The **wallet app** is born on every character and holds every credential kind; it lends `pay` and
`wallet`. A card can be issued on any account with a cap and a named holder, and over-cap spends are
refused — that is the house card dealt to a keeper at hire. ⚠ What is missing is **one character letting
another spend from their account**: today only a business seat can, and only for its own house. No new
app is needed — the wallet app is the home.

## 2. ⭐⭐ The grant **[DECIDED]**

**Any account holder can grant another character a capped right to spend on that account.**

| part | says |
|---|---|
| **from** | the account — a personal one, or a house account if you hold its buying seat |
| **to** | the named holder |
| **cap** | the most it can spend |
| **until** | a date, one errand (ends at turn-in), or until revoked |
| **where** (optional) | only at certain counters or kinds of shop — a purchasing card's merchant restriction (*Market Street only*) |

- **The verbs are the wallet's subcommands** — `wallet grant <who> <cap>`, `wallet revoke <who>`; `wallet`
  lists grants given and held.
- **Every spend shows on the owner's statement with who made it**, and a grant can be revoked at any
  moment. Misuse is not walled — it is visible and remembered (regard), the bar's *theft is priced*.
- **From a house account, a grant needs the seat's buying authority** (`purchases: true`) — nobody grants
  what they could not spend.
- ⭐ What it is for: a friend's errand, a guild treasurer, a crew buying for the boat, Mara sending a
  runner.

## 3. Two presentations of one grant **[DECIDED]**

- **On the phone — a named-holder credential.** Only that character can spend it; a stolen phone does not
  carry it. The realistic default.
- **The physical card — a bearer instrument, as content.** Whoever holds it spends, up to the cap — a
  dropped company card, a card handed to a stranger. A bank branch prints one against a grant — in
  Eternal City an instant-issue machine in the unstaffed branch
  ([eternal-city-slate](../world/eternal-city-slate.md) § 6e).
- **Grants live on the preloaded wallet**, not the bank's installable app (§ 6e there): spending authority
  is a payment matter, and an NPC keeper needs no app to grant a runner.

A bearer instrument and a named-holder credential really do behave differently; lens 3a keeps the
difference.
