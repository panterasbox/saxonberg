# row-folders path maps

Written at W0 (row-folders build). One file per planned move commit; each is `old path: new path`. A wave regenerates its map against merged master before moving (D4/D5) and corrects the file in place.

| map | wave | entries | what |
|---|---|---|---|
| `w4-stuff-thing.yaml` | W4 | 37 | /stuff/thing: 37 move, 22 stay |
| `w4-stuff-thing-fixture.yaml` | W4 | 11 | /stuff/thing/fixture: 11 move, 16 stay |
| `w4-trade-cooking-thing.yaml` | W4 | 24 | /trade/cooking/thing: 24 move, 15 stay |
| `w4-trade-farming-thing.yaml` | W4 | 22 | /trade/farming/thing: 22 move, 13 stay |
| `w4-trade-ceramics-thing.yaml` | W4 | 17 | /trade/ceramics/thing: 17 move, 18 stay |
| `w4-world-testbed-thing.yaml` | W4 | 12 | /world/testbed/thing: 12 move, 23 stay |
| `w4-trade-tanning-thing.yaml` | W4 | 23 | /trade/tanning/thing: 23 move, 8 stay |
| `w4-trade-smithing-thing.yaml` | W4 | 19 | /trade/smithing/thing: 19 move, 9 stay |
| `w4-trade-distilling-thing.yaml` | W4 | 15 | /trade/distilling/thing: 15 move, 13 stay |
| `w4-trade-hospitality-thing.yaml` | W4 | 10 | /trade/hospitality/thing: 10 move, 17 stay |
| `w4-trade-carpentry-thing.yaml` | W4 | 14 | /trade/carpentry/thing: 14 move, 12 stay |
| `w4-trade-painting-thing.yaml` | W4 | 7 | /trade/painting/thing: 7 move, 19 stay |
| `w4-stuff-material-food.yaml` | W4 | 10 | /stuff/idea/material/food: 10 move, 21 stay |
| `w4-trade-distilling-material.yaml` | W4 | 17 | /trade/distilling/idea/material: 17 move, 11 stay |
| `w4-discipline.yaml` | W4 | 20 | /platform/idea/Discipline: 20 move, 22 stay |
| `w4-world-terminus.yaml` | W4 | 830 | Terminus zones into districts (city, ships, coast, country, hills) with every row beneath; the budget office to idea/. Documents and wire/e2e citers under the same prefixes move by the prefix rule. |
| `w5-singletons-registry.yaml` | W5 | 17 | /platform/idea *Registry rows (their .ts and tests move with them; all *Registry class files join the folder) |
| `w5-singletons-catalogue.yaml` | W5 | 12 | /platform/idea *Catalogue rows (their .ts and tests move with them; all *Catalogue class files join the folder) |
| `w5-singletons-source.yaml` | W5 | 5 | /platform/idea *Source rows (their .ts and tests move with them; all *Source class files join the folder) |
| `w5-singletons-warden.yaml` | W5 | 5 | /platform/idea *Warden rows (their .ts and tests move with them; all *Warden class files join the folder) |
| `w5-singletons-standings.yaml` | W5 | 3 | /platform/idea *Standings rows (their .ts and tests move with them; all *Standings class files join the folder) |
| `w5-readings.yaml` | W5 | 23 | readings by scope: here-only, subject-only; both-scoped stay (with their classes) |
| `w5-quantity-compound.yaml` | W5 | 12 | QuantityMarshaller.pathFor puts a compound unit under compound/ |
| `w3-reasons.yaml` | W3 | 255 | reasons by the subsystem that refuses (prefix, else emitter; W3 confirms each unprefixed one by grep of its emitter) |
| `w3-topics.yaml` | W3 | 31 | each family's children in the folder named for its head |
| `w3-kinds.yaml` | W3 | 46 | document kinds by the subsystem a kind serves |
| `w3-emotes.yaml` | W3 | 34 | emotes by what does the expressing (W3 checks each against its tags) |
| `w3-body-modules.yaml` | W3 | 28 | body modules by region, the name's first word |
| `w3-recipes-smithing.yaml` | W3 | 18 | the parts another recipe assembles |
| `w3-recipes-cooking.yaml` | W3 | 3 | by discipline: butchery |
| `w3-settings.yaml` | W3 | 72 | platform settings by subsystem area (pack-relative; the record key stays the basename) |
| `w3-aromas.yaml` | W3 | 134 | aroma roots under grouping folders (not parents); each root's children move with it |
| `w6-stream.yaml` | W6 | 29 | stream: controllers (rows, .ts, bases; tests follow) in verb folders; 4 controller modules and 8 views stay at the category |
| `w6-banking.yaml` | W6 | 33 | banking: controllers (rows, .ts, bases; tests follow) in verb folders; 1 controller modules and 6 views stay at the category |
| `w6-author.yaml` | W6 | 22 | author: controllers (rows, .ts, bases; tests follow) in verb folders; 9 controller modules and 13 views stay at the category |
| `w6-shell.yaml` | W6 | 39 | shell: controllers (rows, .ts, bases; tests follow) in verb folders; 18 controller modules and 23 views stay at the category |
| `w6-system.yaml` | W6 | 74 | system: controllers (rows, .ts, bases; tests follow) in verb folders; 14 controller modules and 20 views stay at the category |
| `w6-inventory.yaml` | W6 | 41 | inventory: controllers (rows, .ts, bases; tests follow) in verb folders and views+controllers in sub-areas; 18 controller modules and 16 views stay at the category |
| `w6-social.yaml` | W6 | 140 | social: controllers (rows, .ts, bases; tests follow) in verb folders and views+controllers in sub-areas; 1 controller modules and 0 views stay at the category |
