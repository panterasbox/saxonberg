# Eternal City slate — the city stood up to supply the bar

> **Status: DESIGNED** — held 2026-11-29 with the owner, out of the demand conversation
> ([demand-slate](../society/demand-slate.md)). Nothing is built.
> **Left:** the `eternal-city` pack · Market Street and its sections · the four import shops and the
> bank branch · the TPA terminal · the power intertie in a blind alley (waits on the power-utility
> build's first wave) · the lounge repointed off the placeholder city
> **Size:** a content build, after the power utility's intertie

Related: [daves-bar-slate](./daves-bar-slate.md) § *Demand at the bar* (the trace that admits
everything here) · [markets-slate](../society/markets-slate.md) (imports at a ceiling, named
honestly) · [settlement-model.md](../../settlement-model.md) (*a city is where the general store
fragments*; a LULU is sited away) · [power-utility-slate](../trades/power-utility-slate.md)
§ *Power is a good* · [fast-travel-slate](../engine/fast-travel-slate.md) § *Whose mana* ·
[place-names-slate](./place-names-slate.md) (Terminus is *the Eternal City*) ·
[wholesale-market-slate](../society/wholesale-market-slate.md) (the merchant house that comes later).

## 0. The ask **[DECIDED — the owner]**

*"is this supposed to be long term content or just more placeholder. right now we have like one general
store that stocks everything in the game because its just easiest to stand up tests. but if players are
actually gonna be making this run I dont want them seeing any of that … for the demo instance we're
putting on AWS you just get the bar, the lounge, and whatever content we decide we need to supply them
economically. no university, no dorms, no onboarding, none of that yet … maybe call it eternal city for
now, and it'll be the seed of a new terminus when we finally start making the actual city."*

## 1. ⭐⭐ What it is **[DECIDED]**

- **Permanent content, admitted from a trace.** A shop, a job or a fixture exists here only if a line
  in the bar's demand trace leads to it — the vocations demand test applied to a city. A second venue
  later is more lines, not a rewrite (lenses 1 and 2).
- **Its own pack, `eternal-city`, rooted at `/world/eternal-city`.** Real content, no test fixtures,
  no catch-all shop. When Terminus is built for real it moves there in one deliberate rename sweep —
  the canon already calls Terminus *the Eternal City*, so the name is the city's own, used early.
- **The demo installs only what it needs** — the platform, the lounge, `eternal-city` and the trade
  packs it uses. The rest are not installed at all. On the owner's machine both cities install and the
  placeholder city's terminal is taken off the TPA board, so only the owner and the tests reach it.
- ⚠ **The lounge points at the placeholder today** — every par line names the Terminus distributor
  and the bar banks at its Goodkin branch. It repoints to Eternal City, so the lounge stops depending
  on the `terminus` pack.

## 2. ⭐ Every good is an import **[DECIDED]**

The owner: *"right now all goods are going to be imports. this is meant to be long-term permanent
content so I dont want to stand up farms that I have no one to operate yet … if it's all imports that
doesn't mean its all sold at the same store."* Each shop imports its own lines, and **every label says
where the goods came from** (markets-slate's honest backstop). The merchant house in between is
wholesale-market-slate's, later.

| shop | what the bar buys there | why it is its own shop |
|---|---|---|
| **a wine and spirits merchant** | spirits, liqueurs, bitters, wine, **vermouth**, ale and lager | goods that keep; a licensed trade |
| **a greengrocer** | citrus, mint, olives, cherries, cranberries | goods that spoil; bought fresh |
| **a grocer** | sugar, coffee, syrup, juices, soda and tonic, **vinegar** | dry and shelf-stable goods |
| **a restaurant supply store** | **glassware** now; bar tools and equipment later | trade equipment (the owner: *"I've never heard of a bar supply store. I've heard of restaurant supply stores"*) |

The shops close the bar's three supply gaps (vermouth, vinegar, glassware — the par sheet's
no-producer lines). Each has a clerk; clerks earn wages and do not drink at the bar.

## 3. ⭐ Market Street **[DECIDED — the name and the shape; the layout is a lean]**

The owner: *"the street can be called Market Street and probably has a few sections and dead ends."*
One street off the TPA terminal, growing as the trace admits more. The proposed shape (section names
are the owner's to give):

| section | what is there |
|---|---|
| the terminal end | where you arrive; the **bank branch** — money before shopping |
| the middle stretch | the greengrocer and the grocer, the daily trades |
| the far end | the wine and spirits merchant |
| a dead-end court | the restaurant supply store and its loading dock — trade customers, not passers-by |
| a blind alley or two | the **power intertie** (§ 5); the backs of shops; room for what comes later |

⭐ **The run has a shape you can learn** — bank, produce, spirits, the court, back to the terminal.

## 4. The route and money **[DECIDED]**

- **The lounge shares no ground with the city** (*"the lounge is not in the same dimension as eternal
  city"*). People travel by TPA; the market run is walk to the lounge terminal → hop → Market Street →
  hop back.
- **Fares are part of the run.** Leaving the lounge, the mana portion costs nothing (the terminal runs
  on the cellar's node — fast-travel-slate § *Whose mana*); the return leaves on the TPA's own mana and
  pays its posted price. The bar posts the run as goods + fare + a fee; a run too small to cover its
  fare is not worth posting, so the weekly cadence comes out of the arithmetic.
- **A bank branch** — the house account, wages, players' wallets and cards. The bar banks at Goodkin
  today (a corpo pack); its branch belongs here.

## 5. ⭐ Power: an intertie in a blind alley **[DECIDED]**

The owner, rejecting a stand-in substation as a dodge: *"we actually do want places to import power
the same way they can import goods, that's just good for content authors (as we're seeing now)."* So
Eternal City is **born importing power**: the blind alley holds the **intertie** where the up-country
line enters, with a contracted capacity and a posted tariff; one feeder runs it down Market Street to
the shops, the bank and the street lights. It waits on the power-utility build's first wave
([power-utility-slate](../trades/power-utility-slate.md) § *Power is a good*), which comes first.
When Terminus gets its dam, the dam is the source the same feeders plug into.

The load is small: the street lights, the greengrocer's cold case. The terminal runs on TPA mana.
Rejected: lamp-oil (commits the city to an epoch the bar's fridge and TVs already contradict, and
adds a fuel to carry); a fuel power house (a building, fuel and staff for one street).

## 6. Open

1. **The money loop.** With every good and every kWh imported, money drains at the edge; the reserve's
   faucet (the bar's subsidy, opening advances, wages) has to equal that drain at steady state —
   markets-slate's price levers and import ceiling are the dials. Presented, not ruled.
2. **Who owns the utility** — power-utility-slate's office · corpo · co-op fork; the default here is
   the city's own utility with no venue.
3. **The section names** of Market Street, and the clerks' cast.
