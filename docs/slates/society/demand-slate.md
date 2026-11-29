# Demand slate — what the world needs, and how anyone knows

> **Status:** UNBUILT — opened 2026-11-29 when the front page's Play block was pulled out of the
> front-page-sources build (MR !686) for its own design conversation (owner: *"pull it out, we'll
> design demand separately"*).
> **Left:** what counts as a need · seats held by NPCs · reading demand world-wide without loading
> the world · whether a derived summary may persist · ranking, and what a stranger learns from it ·
> the front page's Play block as its first consumer
> **Size:** a build (economy-led; the front page is one reader of it)

Related: [front-page-slate § 3, § 6 item 3](../client/front-page-slate.md) (the owner's 2026-11-20
decision that Play shows demand), [economy-slate](./economy-slate.md),
[livelihood-slate](./livelihood-slate.md), [markets-slate](./markets-slate.md),
[employment.md](../../subsystems/employment.md), [retail.md](../../subsystems/retail.md),
[contract.md](../../subsystems/contract.md), [document-store.md § The verb test](../../subsystems/document-store.md).

## Why this is its own design

The front page's Play chamber was meant to show *"what the world needs right now — the economy's
unmet demand, derived, never written"* (front-page-slate § 3, the owner). Building it showed that
**"need" is not yet defined anywhere in the economy**: employment knows `headcount − holders`, retail
knows a line below `par`, the job board knows open gigs, but nothing says which of those is a
*player's* opportunity, and nothing can read them across the world without loading it. Those are
economy questions; the front page is just the first reader.

## What the pulled build did (for reference, not a decision)

Git has it: `d550a9952` (W4), `035dbd0db`, `32d269c73` on `build/front-page-sources`. Each house
filed a derived `house-needs` document on the hourly roster tick (its largest opening, its
deepest-short `buys: true` line); the page ranked the filings with two index reads; never-visited
houses were stood up four per game hour to file a first report; gigs were read live from
`contracts`. The gig *naming* (`ContractRecord.namedActPhrase`, `TemplateApi.presentationOf`) stayed
in !686 because the `job` board uses it.

## Open questions

1. **What counts as a need.** Is a `buys: true` line below par a need when the keeper restocks
   itself from a supplier? The 11-20 slate said *"goods counters want and have no stock of"* —
   narrower. Is a need *a thing a player could do something about right now*?
2. **Seats held by NPCs.** Is an NPC-filled seat open to a player (displacement), or filled? Holders
   are counted only from loaded characters today, so openings move across a restart.
3. **Reading it world-wide.** Load on use, never search: a house's openings and a counter's stock
   exist only on the live house. Options: a derived filing per house (the pulled shape), a filing
   only by houses that have been live (never-visited houses absent until visited), a summary the
   economy's own ticks keep, or something the record already holds.
4. **Persisting derived state.** document-store.md says derivable state should not persist; the
   pulled build argued the `location_graph` precedent. The owner's call.
5. **Ranking and pedagogy.** One of each kind, largest first (the pulled lean, lens 1)? Newest?
   A rotation? What should a stranger *learn* from three lines? (front-page-slate § 9 open 4.)
6. **Beyond the front page.** Does the same read become an in-world surface (a board, the Gazette's
   jobs column, the monthly jobs report — separation-of-powers-slate)?
