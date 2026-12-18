# eternal-city

Market Street — the market district stood up to supply the bar
([eternal-city-slate](../../../docs/slates/world/eternal-city-slate.md) § 6o).
Root `/world/eternal-city`; the Compact holds title and the executive
maintains it. Rows only, no `src/`. The path names the city; no prose does
(§ 0b) — every street room is just *Market Street*.

| where | what |
|---|---|
| `content/world/eternal-city.yaml` | the zone |
| `content/address/market-street.yaml` | the locality (grid-lit), at `/address/market-street` |
| `content/world/eternal-city/place/` | the corner, the middle, the far end (each *Market Street*), an Alley; `kind/` the street, the shop |
| `content/world/eternal-city/thing/` | the TPA booth and its console, the street's cell, the intertie; `kind/` the trade counter, the street console, the produce bag, the jar, the keg, the wine bottle |
| `content/world/eternal-city/idea/grid/` | the feeder and the Compact Utility |
| `content/world/eternal-city/<venue>/` | ⭐ **by venue** (alpha-places, at the !861 merge): `goodkin/`, `greengrocer/`, `grocer/`, `merchant/`, `restaurant-supply/`, `trade-court/` — each holds its room (`place/`), its counter and the imports it sells (`thing/`, a folder per family), and its Business (`idea/<venue>`); the Trade Court also the freight console, Market Street Carriers and the carter |

The state's houses extend `/platform/idea/kind/office-appointed` (the
Prime Minister's office appoints; they bank at Goodkin). A shop's light is
a property of the shop (`lighting:` on the shop kind — alpha-places W10).

Every good is an import labeled *Imported by <shop>, Market Street* (§ 6i),
priced per § 6d; the counters sell to the trade only.
