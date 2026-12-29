# Flavor census — after-w2

Written by `FLAVOR_CENSUS=<stage> pnpm -C packages/server flavor-census` (`packages/server/scripts/flavor-census.ts`, whose header says what
is held fixed). One taster, not hungry, never having eaten anything; one plain making of each recipe from pinned inputs.
Taste words are what `taste` says, the smell column is what `smell` says, the number beside the liking runs from −1 to 1
and is never shown to a player, and the last column is the nutrition label for the whole making.

26 of 26 bar lines · 19 plated dishes · 42 other food recipes · 186 food materials · 2 that could not be made.

## The bar's menu

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Martini** `martini` | 0.06 L gin, 0.01 L dry-vermouth, garnish olive | barely bitter, barely sour · clearly of wood | faintly of wood | delicious (0.76) | Contains: alcohol 25.9mg |
| **Gin & tonic** `gin-tonic` | 0.05 L gin, 0.15 L tonic, garnish lime | clearly sweet, faintly bitter · faintly of wood | barely of wood | delicious (0.70) | Contains: alcohol 14.9mg |
| **Negroni** `negroni` | 0.03 L gin, 0.03 L sweet-vermouth, 0.03 L bitter-liqueur, garnish orange | strongly bitter, clearly sweet, faintly sour · faintly of herbal | faintly of orange | delicious (0.72) | Contains: alcohol 21.2mg |
| **Tom Collins** `tom-collins` | 0.05 L gin, 0.03 L lemon-juice, 0.02 L simple-syrup, 0.1 L soda-water | clearly sour, clearly sweet · faintly of wood | barely of wood | delicious (0.93) | Contains: alcohol 14.7mg |
| **Gimlet** `gimlet` | 0.06 L gin, 0.02 L lime-juice, 0.02 L simple-syrup | clearly sweet, strongly sour · faintly of wood | faintly of wood | delicious (0.78) | Contains: alcohol 17.4mg |
| **Vodka soda** `vodka-soda` | 0.05 L vodka, 0.15 L soda-water, garnish lime | barely salty · faintly of alcohol | barely of citrus | delicious (1.00) | Contains: alcohol 15.2mg |
| **Moscow mule** `moscow-mule` | 0.05 L vodka, 0.015 L lime-juice, 0.12 L ginger-beer | clearly sweet, clearly sour · faintly of ginger | barely of ginger | delicious (1.00) | Contains: alcohol 14.8mg |
| **Cosmopolitan** `cosmopolitan` | 0.045 L vodka, 0.015 L orange-liqueur, 0.03 L cranberry-juice, 0.015 L lime-juice | strongly sour, clearly sweet, barely bitter · faintly of alcohol | faintly of orange | delicious (0.90) | Contains: alcohol 18.1mg |
| **Screwdriver** `screwdriver` | 0.05 L vodka, 0.15 L orange-juice | clearly sweet, clearly sour · faintly of orange | barely of alcohol | delicious (0.99) | Contains: alcohol 14.8mg |
| **Old fashioned** `old-fashioned` | 0.06 L blended-whisky, 0.005 L sugar, 0.002 L bitters, garnish orange | clearly sweet, faintly bitter · faintly of alcohol | faintly of orange | delicious (0.73) | Contains: alcohol 18.8mg |
| **Whiskey sour** `whiskey-sour` | 0.06 L blended-whisky, 0.03 L lemon-juice, 0.02 L simple-syrup | strongly sour, clearly sweet · faintly of alcohol | barely of lemon | delicious (0.91) | Contains: alcohol 17.5mg |
| **Manhattan** `manhattan` | 0.06 L blended-whisky, 0.03 L sweet-vermouth, 0.002 L bitters, garnish cherry | clearly sweet, faintly bitter, faintly sour · faintly of alcohol | faintly of alcohol | delicious (0.85) | Contains: alcohol 26.2mg |
| **Whiskey ginger** `whiskey-ginger` | 0.05 L blended-whisky, 0.15 L ginger-beer | clearly sweet · faintly of ginger | barely of ginger | delicious (1.00) | Contains: alcohol 14.8mg |
| **Daiquiri** `daiquiri` | 0.06 L rum-light, 0.025 L lime-juice, 0.015 L simple-syrup | strongly sour, clearly sweet · faintly of alcohol | faintly of alcohol | delicious (0.82) | Contains: alcohol 17.7mg |
| **Mojito** `mojito` | 1 × mint, 1 × lime, 0.005 L sugar, 0.05 L rum-light, 0.1 L soda-water | strongly sour, faintly sweet · faintly of alcohol | barely of alcohol | delicious (0.79) | water 200000mg, sugar 4020mg, vitamin-c 67.6mg, fibre 2560mg · Contains: alcohol 10.1mg |
| **Dark & stormy** `dark-and-stormy` | 0.05 L rum-dark, 0.15 L ginger-beer, garnish lime | clearly sweet · faintly of ginger | barely of ginger | delicious (0.98) | Contains: alcohol 14.8mg |
| **Cuba libre** `cuba-libre` | 0.05 L rum-light, 0.15 L cola, garnish lime | clearly sweet, faintly bitter, barely sour · faintly of alcohol | barely of alcohol | delicious (0.95) | Contains: alcohol 14.8mg |
| **Margarita** `margarita` | 0.05 L tequila, 0.02 L orange-liqueur, 0.02 L lime-juice | strongly sour, clearly sweet, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.80) | Contains: alcohol 21.3mg |
| **Paloma** `paloma` | 0.05 L tequila, 0.15 L grapefruit-soda, 0.01 L lime-juice, garnish lime | clearly sweet, clearly sour, faintly bitter · faintly of alcohol | barely of citrus | delicious (0.90) | Contains: alcohol 14.8mg |
| **Aperol spritz** `aperol-spritz` | 0.06 L aperitivo, 0.09 L sparkling, 0.03 L soda-water, garnish orange | strongly bitter, faintly sweet, faintly sour · faintly of alcohol | faintly of orange | delicious (0.67) | Contains: alcohol 11.7mg |
| **Coffee** `coffee` | 0.25 L coffee | strongly bitter, faintly sour · clearly of coffee | clearly of coffee | indifferent (0.06) | — |
| **Pint** `pint` | 0.5 L ale | clearly bitter, barely sweet, barely sour · clearly of alcohol | faintly of alcohol | good (0.26) | carb 12200mg, sugar 7.52mg, water 865000mg · Contains: alcohol 13.2mg |
| **Glass of red** `glass-of-red` | 0.15 L red | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | Contains: alcohol 13.4mg |
| **Glass of white** `glass-of-white` | 0.15 L white | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | sugar 19.2mg, water 824000mg · Contains: alcohol 12.4mg |
| **Glass of sparkling** `glass-of-sparkling` | 0.15 L sparkling | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | Contains: alcohol 11.5mg |
| **Soft drink** `soft-drink` | 0.2 L cola | clearly sweet, faintly bitter, barely sour · faintly of spice | barely of spice | delicious (0.83) | — |

## Plated dishes

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Baked Custard** `baked-custard` | 2 × egg, 0.4 L milk | faintly sweet, barely umami · faintly of milk | faintly of milk | delicious (0.96) | fat 78000mg, protein 83800mg, sugar 57700mg, water 1310000mg |
| **Boiled Roots** `boiled-roots` | 0.4 L water, 2 × root-vegetables | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 1510000mg, carb 146000mg, protein 20600mg, fat 3430mg |
| **Clear Broth** `clear-broth` | 0.6 L water, 1 × stew-meat | barely umami · faintly of flesh | faintly of flesh | delicious (0.97) | water 427000mg, protein 122000mg, fat 54900mg |
| **Creamed Mash** `creamed-mash` | 1 × root-vegetables, 0.2 L milk, 0.05 L tallow | faintly sweet, barely bitter · barely of milk | faintly of milk | delicious (0.93) | fat 109000mg, protein 31700mg, sugar 18000mg, water 1750000mg, carb 137000mg |
| **Crisp-Fried Cutlet** `crisp-fried-cutlet` | 0.08 L tallow, 1 × stew-meat | faintly umami · faintly of flesh | faintly of flesh | delicious (1.00) | fat 337000mg, water 792000mg, protein 226000mg |
| **Fine Roast** `fine-roast` | 1 × prime-cut | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Hearth Roast** `hearth-roast` | 1 × stew-meat | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Hearty Stew** `hearty-stew` | 0.5 L water, 2 × root-vegetables, 1 × stew-meat | faintly sweet, barely umami, barely bitter · barely of flesh | barely of flesh | delicious (0.87) | water 1350000mg, carb 111000mg, protein 73700mg, fat 28700mg |
| **Pan-Fried Roots** `pan-fried-roots` | 0.05 L tallow, 2 × root-vegetables | faintly sweet, barely bitter · barely of earth | barely of tallow | delicious (0.81) | fat 59500mg, water 1700000mg, carb 164000mg, protein 23100mg |
| **Roasted Roots** `roasted-roots` | 2 × root-vegetables | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 2010000mg, carb 194000mg, protein 27400mg, fat 4570mg |
| **Root Mash** `root-mash` | 1 × root-vegetables | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 1760000mg, carb 170000mg, protein 24000mg, fat 4000mg |
| **Salt-Boiled Roots** `salt-boiled-roots` | 0.4 L salt-water, 2 × root-vegetables | clearly salty, faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.76) | water 1500000mg, carb 145000mg, protein 20400mg, fat 3410mg · Contains: salt-poisoning 13.9mg |
| **Sand-Roasted Roots** `sand-roasted-roots` | 1 × sand, 2 × root-vegetables | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 2010000mg, carb 194000mg, protein 27400mg, fat 4570mg |
| **Seared cut** `seared-cut` | 1 × stew-meat | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Stewed Orchard Fruit** `stewed-orchard-fruit` | 0.2 L water, 2 × cherry | barely sweet, barely sour · barely of cherry | barely of cherry | delicious (0.78) | water 85000mg, sugar 13500mg, vitamin-c 7.26mg |
| **Toasted Cheese** `toasted-cheese` | 1 × lean-loaf, 1 × wedge | clearly salty, faintly sweet, barely sour · faintly of grain | faintly of grain | delicious (0.63) | carb 1800000mg, protein 343000mg, fat 43300mg, sugar 1800mg, water 90200mg |
| **Toasted Ration** `toasted-ration` | 1 × ration-stock | clearly salty, faintly umami · barely of smoke | barely of smoke | delicious (0.88) | water 169000mg, carb 678000mg, protein 212000mg, fat 282000mg |
| **Warmed-through cut** `warmed-through` | 1 × stew-meat | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Wine-Poached Fruit** `wine-poached-fruit` | 0.4 L red, 2 × cherry | clearly sour, barely bitter, barely sweet · faintly of alcohol | faintly of alcohol | delicious (0.72) | water 50700mg, sugar 8040mg, vitamin-c 4.33mg · Contains: alcohol 36.1mg |

## Everything else made to be eaten or drunk, and what goes into it

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Compound gin** `compound-gin` | 0.25 L neutral-spirit, 0.35 L water, 1 × juniper-berries | barely bitter · clearly of wood | clearly of wood | delicious (0.64) | water 73200mg, fibre 14600mg · Contains: alcohol 179mg |
| **Crush** `crush` | 6 × grape | strongly sweet, clearly sour · faintly of fruit | clearly of fruit | delicious (0.92) | sugar 220mg, water 780000mg |
| **Crushed cane** `crush-cane` | 1 × cane | strongly sweet · faintly of green | faintly of green | delicious (0.98) | sugar 480000mg, water 500000mg |
| **Crush comb** `crush-comb` | 1 × comb | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 820000mg, water 170000mg |
| **Dark rum wash** `dark-rum-wash` | 4 L blackstrap, 16 L water | clearly sweet · faintly of sugar | clearly of sugar | delicious (0.95) | sugar 7680000mg, water 8000000mg |
| **Dog bread** `dog-loaf` | 0.5 L bran, 1 × offal, 0.2 L bone-meal, 0.1 L tallow | faintly umami, barely bitter · faintly of flesh | faintly of flesh | indifferent (0.08) | carb 107000mg, protein 176000mg, fibre 219000mg, water 389000mg, fat 201000mg |
| **Dough** `dough` | 1 L wheat-flour, 0.6 L water, 0.005 L salt | clearly salty · barely of grain | barely of grain | delicious (0.68) | carb 6900000mg, protein 784000mg |
| **Dry vermouth** `dry-vermouth` | 0.6 L white, 0.12 L neutral-spirit, 1 × juniper-berries | clearly sour, faintly bitter · faintly of alcohol | clearly of alcohol | delicious (0.87) | sugar 78.9mg, water 3470000mg, fibre 14800mg · Contains: alcohol 138mg |
| **Enriched dough** `enriched-dough` | 1 L wheat-flour, 0.4 L water, 2 × egg, 0.005 L salt | clearly salty, barely sweet · barely of grain | barely of grain | delicious (0.64) | carb 6480000mg, protein 819000mg, fat 69300mg, water 490000mg |
| **Flatbread** `flatbread` | 0.5 L dough (from dough) | clearly salty · barely of grain | barely of grain | delicious (0.68) | carb 2150000mg, protein 244000mg |
| **Grain mash** `grain-wash-mash` | 3 L wheat-flour, 1 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 92mg, water 905000mg |
| **Honey must** `honey-must` | 1 L honey, 3 L water | strongly sweet · faintly of honey | clearly of honey | delicious (1.00) | sugar 3210000mg, water 665000mg |
| **Kiln malt** `kiln-malt` | 20 L green-malt | clearly sweet · faintly of grain | clearly of grain | delicious (0.79) | water 40000mg, carb 730000mg, protein 100000mg, fat 20000mg, sugar 80mg |
| **Lager mash** `lager-mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 85mg, water 910000mg |
| **Lean Loaf** `lean-loaf` | 1 L proofed-dough (from dough) | clearly salty · barely of grain | barely of grain | delicious (0.68) | carb 2420000mg, protein 275000mg |
| **Light rum wash** `light-rum-wash` | 4 L molasses, 16 L water | clearly sweet · faintly of sugar | clearly of sugar | delicious (0.95) | sugar 7680000mg, water 8000000mg |
| **Mash** `mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 90mg, water 905000mg |
| **Milk dough** `milk-dough` | 1 L wheat-flour, 0.6 L milk, 0.005 L salt | clearly salty, faintly sweet · faintly of milk | faintly of milk | delicious (0.87) | carb 6800000mg, protein 889000mg, fat 120000mg, sugar 170000mg, water 3080000mg |
| **Pounded salt** `pound-salt` | 1 × salt-crystals | overpoweringly salty | — | revolting (-1.00) | — |
| **Pounded sugar** `pound-sugar` | 1 × sugar-loaf | overpoweringly sweet | — | delicious (0.74) | — |
| **Pressed grapefruit juice** `press-grapefruit` | 1 × grapefruit | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | — |
| **Pressed lemon juice** `press-lemon` | 1 × lemon | overpoweringly sour · clearly of lemon | faintly of lemon | indifferent (0.08) | — |
| **Pressed lime juice** `press-lime` | 1 × lime | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.04) | — |
| **Press Olive Oil** `press-olive-oil` | 3 × olive | clearly bitter · faintly of oil | faintly of oil | good (0.58) | fat 1000000mg |
| **Pressed orange juice** `press-orange` | 1 × orange | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | — |
| **Render Tallow** `render-tallow` | 2 × suet | barely umami · faintly of tallow | faintly of tallow | delicious (1.00) | fat 990000mg, water 5000mg |
| **Rennet** `rennet` | 1 × vell, 0.02 L salt, 0.5 L water | strongly salty, faintly sour · faintly of sour | clearly of sour | good (0.58) | water 2380000mg, protein 126000mg, fat 22200mg |
| **Ricotta** `ricotta` | 2 L whey | faintly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 100000mg, protein 110000mg, sugar 30000mg, water 740000mg |
| **Salt-cured cut** `salt-cure` | 1 × stew-meat, 0.2 L salt | strongly salty, faintly umami · faintly of flesh | faintly of flesh | delicious (0.61) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Salted wheel** `salt-wheel` | 1 × wedge, 0.3 L salt | strongly salty, clearly sour · clearly of sour | faintly of sour | good (0.37) | fat 137000mg, protein 114000mg, sugar 5710mg, water 286000mg |
| **Sausage** `sausage` | 2 × stew-meat, 1 × leaf-fat, 1 × casing | faintly umami · faintly of flesh | faintly of flesh | delicious (0.63) | water 3070000mg, protein 854000mg, fat 6300000mg |
| **Scalded milk** `scald-milk` | 1 L milk | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 34000mg, protein 33000mg, sugar 48000mg, water 870000mg |
| **Scraped casing** `scrape-casing` | 1 × offal, 0.5 L water | faintly umami, barely bitter · faintly of flesh | faintly of flesh | revolting (-0.65) | water 310000mg, protein 89200mg, fat 17000mg |
| **Simple syrup** `simple-syrup` | 0.25 L sugar, 0.25 L water | overpoweringly sweet | — | delicious (0.88) | — |
| **Smoked cut** `smoke-cure` | 1 × stew-meat | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 1070000mg, protein 305000mg, fat 137000mg |
| **Spin comb** `spin-comb` | 1 × comb | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 820000mg, water 170000mg |
| **Steep barley** `steep-barley` | 1 × barley, 20 L water | barely sweet · barely of grain | faintly of grain | delicious (0.75) | carb 36600000mg, protein 5270000mg |
| **Sweet vermouth** `sweet-vermouth` | 0.55 L red, 0.12 L neutral-spirit, 1 × juniper-berries, 0.1 L sugar | strongly sweet, clearly sour, faintly bitter · faintly of alcohol | clearly of alcohol | delicious (0.95) | water 69900mg, fibre 14000mg · Contains: alcohol 130mg |
| **Tea** `tea` | 0.25 L tea | strongly bitter · clearly of herbal | clearly of herbal | indifferent (-0.11) | — |
| **Blended whisky** `vat-whisky` | 0.3 L whiskey, 0.45 L grain-whisky | barely bitter · clearly of alcohol | clearly of alcohol | delicious (0.71) | Contains: alcohol 238mg |
| **Wash mash** `wash-mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 95mg, water 900000mg |
| **White crush** `white-crush` | 6 × grape | strongly sweet, clearly sour · faintly of fruit | clearly of fruit | delicious (0.92) | sugar 200mg, water 800000mg |

## Could not be made

- **Black pudding** `black-pudding` — insufficient-input (water)
- **Crushed ice** `crush-ice` — no-glass (/trade/bottling/thing/ice-bag)

## Food materials

Each poured alone, 0.4 L in an open vessel. The label is one serving's.

| material | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|
| blend `/platform/idea/material/blend` | — | — | indifferent (0.00) | Contains: alcohol 18mg |
| cooked fare `/platform/idea/material/cooked` | — | — | indifferent (0.00) | — |
| bittern `/stuff/idea/material/bulk/bittern` | overpoweringly bitter, overpoweringly salty | — | revolting (-1.00) | — |
| fouled-water `/stuff/idea/material/bulk/fouled-water` | — | — | indifferent (0.00) | Contains: dysentery 12mg |
| ice `/stuff/idea/material/bulk/ice` | — | — | indifferent (0.00) | — |
| salt water `/stuff/idea/material/bulk/salt-water` | strongly salty | — | indifferent (-0.01) | Contains: salt-poisoning 35mg |
| saltpeter liquor `/stuff/idea/material/bulk/saltpeter-liquor` | — | — | indifferent (0.00) | — |
| tainted-water `/stuff/idea/material/bulk/tainted-water` | — | — | indifferent (0.00) | Contains: lead 6mg |
| urine `/stuff/idea/material/bulk/urine` | clearly of stale urine | clearly of stale urine | revolting (-1.00) | — |
| water `/stuff/idea/material/bulk/water` | — | — | indifferent (0.00) | — |
| birch sap `/stuff/idea/material/food/birch-sap` | barely sweet · barely of wood | barely of wood | delicious (0.71) | sugar 20000mg, water 970000mg |
| bread `/stuff/idea/material/food/bread` | clearly salty, faintly sweet · faintly of grain | faintly of grain | good (0.54) | carb 500000mg, protein 85000mg |
| barley flour `/stuff/idea/material/food/cereal/barley-flour` | barely sweet · barely of grain | barely of grain | delicious (0.67) | carb 795000mg, protein 78000mg |
| barley grain `/stuff/idea/material/food/cereal/barley-grain` | barely sweet · barely of grain | barely of grain | delicious (0.79) | carb 730000mg, protein 105000mg |
| bran `/stuff/idea/material/food/cereal/bran` | barely bitter · barely of grain | barely of grain | good (0.57) | carb 210000mg, protein 155000mg, fibre 430000mg, water 100000mg, fat 40000mg |
| grist `/stuff/idea/material/food/cereal/grist` | barely sweet · barely of grain | barely of grain | delicious (0.80) | water 40000mg, carb 730000mg, protein 100000mg, fat 20000mg, sugar 80mg |
| wheat flour `/stuff/idea/material/food/cereal/wheat-flour` | barely sweet · barely of grain | barely of grain | delicious (0.67) | carb 810000mg, protein 92000mg |
| wheat grain `/stuff/idea/material/food/cereal/wheat-grain` | barely sweet · barely of grain | barely of grain | delicious (0.79) | carb 715000mg, protein 127000mg |
| dog bread `/stuff/idea/material/food/dog-bread` | faintly umami, barely bitter · faintly of grain | barely of grain | good (0.54) | water 100000mg, carb 600000mg, protein 150000mg, fat 60000mg |
| collapsed dough `/stuff/idea/material/food/dough/collapsed-dough` | clearly salty, faintly sour · faintly of yeast | faintly of yeast | delicious (0.79) | carb 465000mg, protein 54000mg |
| dough `/stuff/idea/material/food/dough/dough` | clearly salty · faintly of yeast | faintly of yeast | delicious (0.74) | carb 480000mg, protein 55000mg |
| levain `/stuff/idea/material/food/dough/levain` | clearly sour · clearly of yeast | clearly of yeast | good (0.57) | carb 320000mg, protein 60000mg, water 500000mg |
| proofed dough `/stuff/idea/material/food/dough/proofed-dough` | clearly salty, faintly sour · faintly of yeast | faintly of yeast | delicious (0.78) | carb 470000mg, protein 55000mg |
| egg `/stuff/idea/material/food/egg` | faintly umami · barely of flesh | barely of flesh | delicious (0.78) | protein 126000mg, fat 106000mg, water 750000mg |
| ewe's milk `/stuff/idea/material/food/ewe-milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 70000mg, protein 55000mg, sugar 48000mg, water 815000mg |
| goat's milk `/stuff/idea/material/food/goat-milk` | faintly sweet · faintly of animal | faintly of animal | unpleasant (-0.28) | fat 41000mg, protein 33000mg, sugar 44000mg, water 870000mg |
| malt `/stuff/idea/material/food/malt` | clearly sweet · faintly of grain | faintly of grain | delicious (0.79) | water 40000mg, carb 730000mg, protein 100000mg, fat 20000mg, sugar 80mg |
| maple sap `/stuff/idea/material/food/maple-sap` | faintly sweet · barely of wood | barely of wood | delicious (0.87) | sugar 40000mg, water 970000mg |
| fish flesh `/stuff/idea/material/food/meat/fish-flesh` | faintly umami, barely salty · faintly of flesh | faintly of flesh | delicious (0.71) | water 720000mg, protein 200000mg, fat 70000mg |
| gut `/stuff/idea/material/food/meat/gut` | faintly umami · clearly of flesh | clearly of flesh | revolting (-0.60) | water 790000mg, protein 180000mg, fat 20000mg |
| offal `/stuff/idea/material/food/meat/offal` | faintly umami, faintly bitter · clearly of flesh | clearly of flesh | revolting (-0.60) | water 730000mg, protein 210000mg, fat 40000mg |
| stew meat `/stuff/idea/material/food/meat/stew-meat` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 700000mg, protein 200000mg, fat 90000mg |
| milk `/stuff/idea/material/food/milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 34000mg, protein 33000mg, sugar 48000mg, water 870000mg |
| prune `/stuff/idea/material/food/prune` | clearly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | water 300000mg, sugar 380000mg, carb 190000mg, protein 22000mg, fat 4000mg |
| root vegetable `/stuff/idea/material/food/root-vegetable` | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 880000mg, carb 85000mg, protein 12000mg, fat 2000mg |
| spoiled ration `/stuff/idea/material/food/spoiled-ration` | clearly salty, clearly sour · faintly of rot | faintly of rot | indifferent (-0.10) | water 120000mg, carb 480000mg, protein 150000mg, fat 200000mg · Contains: ptomaine 700mg |
| trail ration `/stuff/idea/material/food/trail-ration` | clearly salty, faintly umami · barely of smoke | barely of smoke | delicious (0.88) | water 120000mg, carb 480000mg, protein 150000mg, fat 200000mg |
| rock salt `/stuff/idea/material/mineral/halite` | overpoweringly salty | — | revolting (-1.00) | — |
| salt `/stuff/idea/material/mineral/salt` | overpoweringly salty | — | revolting (-1.00) | — |
| animal fat `/stuff/idea/material/organic/animal-fat` | barely umami · faintly of fat | faintly of fat | delicious (0.72) | fat 900000mg |
| hay `/stuff/idea/material/organic/hay` | faintly sweet · faintly of green | barely of green | delicious (0.83) | water 150000mg, carb 100000mg, protein 90000mg, fat 20000mg |
| leaf fat `/stuff/idea/material/organic/leaf-fat` | barely umami · faintly of fat | faintly of fat | delicious (0.86) | fat 920000mg, water 50000mg, protein 20000mg |
| saffron `/stuff/idea/material/organic/saffron` | clearly bitter · clearly of saffron | clearly of saffron | indifferent (0.02) | — |
| blistering draught `/stuff/idea/material/potion/blistering-draught` | faintly of potion | faintly of potion | good (0.53) | — |
| mana draught `/stuff/idea/material/potion/mana-draught` | clearly bitter, faintly sweet · faintly of ozone | faintly of ozone | delicious (0.60) | — |
| veiling draught `/stuff/idea/material/potion/veiling-draught` | clearly bitter · faintly of potion | faintly of potion | indifferent (0.11) | — |
| abomasum `/stuff/idea/material/tissue/abomasum` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.97) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| eye `/stuff/idea/material/tissue/eye` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| flesh `/stuff/idea/material/tissue/flesh` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | — |
| fruit-flesh `/stuff/idea/material/tissue/fruit-flesh` | clearly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | — |
| gonad `/stuff/idea/material/tissue/gonad` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| intestine `/stuff/idea/material/tissue/intestine` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.97) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| kidney `/stuff/idea/material/tissue/kidney` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| muscle `/stuff/idea/material/tissue/muscle` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | — |
| belly `/stuff/idea/material/tissue/muscles/belly` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| breast-red `/stuff/idea/material/tissue/muscles/breast-red` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| breast-white `/stuff/idea/material/tissue/muscles/breast-white` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| fish `/stuff/idea/material/tissue/muscles/fish` | faintly umami, barely salty · faintly of flesh | faintly of flesh | delicious (0.71) | water 740000mg, protein 200000mg |
| leg `/stuff/idea/material/tissue/muscles/leg` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| loin `/stuff/idea/material/tissue/muscles/loin` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| neck `/stuff/idea/material/tissue/muscles/neck` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| rib `/stuff/idea/material/tissue/muscles/rib` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| shank `/stuff/idea/material/tissue/muscles/shank` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| shoulder `/stuff/idea/material/tissue/muscles/shoulder` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| tenderloin `/stuff/idea/material/tissue/muscles/tenderloin` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 200000mg |
| organ `/stuff/idea/material/tissue/organ` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| plant-tissue `/stuff/idea/material/tissue/plant-tissue` | barely sweet, barely bitter · barely of green | barely of green | good (0.50) | — |
| swim-bladder `/stuff/idea/material/tissue/swim-bladder` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| udder `/stuff/idea/material/tissue/udder` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| clover nectar `/trade/apiculture/idea/material/clover-nectar` | strongly sweet · faintly of floral | faintly of floral | delicious (1.00) | — |
| fermented honey `/trade/apiculture/idea/material/fermented-honey` | overpoweringly sweet, clearly sour · faintly of honey | faintly of honey | delicious (0.94) | water 200000mg, sugar 650000mg, alcohol 50000mg |
| honey `/trade/apiculture/idea/material/honey` | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 820000mg, water 170000mg |
| cola `/trade/bottling/idea/material/cola` | clearly sweet, faintly bitter, faintly sour · faintly of spice | faintly of spice | delicious (0.81) | — |
| cranberry juice `/trade/bottling/idea/material/cranberry-juice` | clearly sour, clearly sweet, faintly bitter · faintly of fruit | faintly of fruit | delicious (0.71) | — |
| ginger beer `/trade/bottling/idea/material/ginger-beer` | clearly sweet · faintly of ginger | faintly of ginger | delicious (0.95) | — |
| grapefruit soda `/trade/bottling/idea/material/grapefruit-soda` | clearly sweet, clearly sour, faintly bitter · faintly of citrus | faintly of citrus | delicious (0.79) | — |
| orange juice `/trade/bottling/idea/material/orange-juice` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.80) | — |
| soda water `/trade/bottling/idea/material/soda-water` | barely salty | — | good (0.46) | — |
| tonic water `/trade/bottling/idea/material/tonic` | clearly sweet, clearly bitter · barely of citrus | barely of citrus | good (0.57) | — |
| ale `/trade/brewing/idea/material/ale` | clearly bitter, barely sweet, barely sour · clearly of alcohol | faintly of alcohol | good (0.26) | carb 13000mg, sugar 8mg, water 920000mg · Contains: alcohol 14mg |
| cask ale `/trade/brewing/idea/material/cask-ale` | clearly bitter, barely sweet, barely sour · clearly of alcohol | faintly of alcohol | good (0.26) | Contains: alcohol 4mg |
| lager `/trade/brewing/idea/material/lager` | clearly bitter, barely sour, barely sweet · faintly of alcohol | faintly of alcohol | good (0.32) | carb 11000mg, water 925000mg · Contains: alcohol 13mg |
| lager wort `/trade/brewing/idea/material/lager-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 85mg, water 910000mg |
| wort `/trade/brewing/idea/material/wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 90mg, water 905000mg |
| black pudding `/trade/cooking/idea/material/black-pudding` | clearly salty, faintly umami · clearly of flesh | faintly of flesh | delicious (0.68) | water 470000mg, protein 140000mg, fat 200000mg, carb 150000mg |
| casing `/trade/cooking/idea/material/casing` | faintly salty, faintly umami · faintly of flesh | faintly of flesh | unpleasant (-0.30) | water 800000mg, protein 150000mg, fat 30000mg |
| coffee `/trade/cooking/idea/material/coffee` | strongly bitter, faintly sour · clearly of coffee | clearly of coffee | indifferent (0.06) | — |
| olive oil `/trade/cooking/idea/material/olive-oil` | clearly bitter · faintly of oil | faintly of oil | good (0.58) | fat 1000000mg |
| sausage `/trade/cooking/idea/material/sausage` | clearly salty, faintly umami · clearly of flesh | faintly of flesh | delicious (0.66) | water 500000mg, protein 220000mg, fat 250000mg |
| simple syrup `/trade/cooking/idea/material/simple-syrup` | overpoweringly sweet · barely of sugar | barely of sugar | delicious (0.95) | — |
| sugar `/trade/cooking/idea/material/sugar` | overpoweringly sweet | — | delicious (0.74) | — |
| tallow `/trade/cooking/idea/material/tallow` | barely umami · faintly of tallow | faintly of tallow | delicious (1.00) | fat 990000mg, water 5000mg |
| tea `/trade/cooking/idea/material/tea` | strongly bitter · clearly of herbal | clearly of herbal | indifferent (-0.11) | — |
| vell `/trade/cooking/idea/material/vell` | strongly sour, clearly salty · faintly of sour | faintly of sour | good (0.57) | water 780000mg, protein 170000mg, fat 30000mg |
| butter `/trade/dairying/idea/material/butter` | barely salty, barely sweet · faintly of milk | faintly of milk | delicious (0.99) | fat 820000mg, protein 8000mg, water 160000mg |
| buttermilk `/trade/dairying/idea/material/buttermilk` | clearly sour · faintly of sour | faintly of sour | delicious (0.83) | fat 5000mg, protein 33000mg, sugar 45000mg, water 905000mg |
| churned cream `/trade/dairying/idea/material/churned-cream` | faintly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 400000mg, protein 20000mg, sugar 30000mg, water 545000mg |
| cream `/trade/dairying/idea/material/cream` | faintly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 400000mg, protein 20000mg, sugar 30000mg, water 545000mg |
| firm curd `/trade/dairying/idea/material/firm-curd` | clearly sour, barely salty · faintly of sour | faintly of sour | delicious (0.67) | fat 120000mg, protein 110000mg, sugar 15000mg, water 700000mg |
| hard cheese `/trade/dairying/idea/material/hard-cheese` | clearly salty, clearly umami · clearly of sour | clearly of sour | good (0.29) | fat 330000mg, protein 250000mg, sugar 5000mg, water 380000mg |
| rennet `/trade/dairying/idea/material/rennet` | clearly of sour | faintly of sour | delicious (0.62) | water 900000mg |
| renneted milk `/trade/dairying/idea/material/renneted-milk` | faintly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 34000mg, protein 33000mg, sugar 48000mg, water 870000mg |
| ricotta `/trade/dairying/idea/material/ricotta` | faintly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 100000mg, protein 110000mg, sugar 30000mg, water 740000mg |
| scalded milk `/trade/dairying/idea/material/scalded-milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 34000mg, protein 33000mg, sugar 48000mg, water 870000mg |
| skim milk `/trade/dairying/idea/material/skim-milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 3000mg, protein 34000mg, sugar 49000mg, water 905000mg |
| soft cheese `/trade/dairying/idea/material/soft-cheese` | clearly sour, clearly salty · clearly of sour | faintly of sour | good (0.59) | fat 240000mg, protein 200000mg, sugar 10000mg, water 500000mg |
| soft curd `/trade/dairying/idea/material/soft-curd` | clearly sour · faintly of sour | faintly of sour | delicious (0.77) | fat 80000mg, protein 80000mg, sugar 20000mg, water 800000mg |
| whey `/trade/dairying/idea/material/whey` | clearly sour, faintly sweet · faintly of sour | faintly of sour | delicious (0.70) | fat 3000mg, protein 9000mg, sugar 48000mg, water 935000mg |
| yoghurt `/trade/dairying/idea/material/yoghurt` | clearly sour, faintly sweet · faintly of sour | faintly of sour | delicious (0.85) | fat 34000mg, protein 40000mg, sugar 30000mg, water 870000mg |
| dark rum wash `/trade/distilling/idea/material/dark-rum-wash` | clearly sour, faintly sweet · faintly of sugar | faintly of sugar | delicious (0.80) | Contains: alcohol 71mg |
| dark rum wort `/trade/distilling/idea/material/dark-rum-wort` | clearly sweet · faintly of sugar | faintly of sugar | delicious (0.89) | sugar 120mg, water 880000mg |
| distiller's wort `/trade/distilling/idea/material/distillers-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 95mg, water 900000mg |
| grain wort `/trade/distilling/idea/material/grain-distillers-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 92mg, water 905000mg |
| grain wash `/trade/distilling/idea/material/grain-wash` | faintly sour, barely sweet · faintly of grain | faintly of grain | delicious (0.87) | Contains: alcohol 63mg |
| light rum wash `/trade/distilling/idea/material/light-rum-wash` | clearly sour, faintly sweet · faintly of sugar | faintly of sugar | delicious (0.80) | Contains: alcohol 71mg |
| light rum wort `/trade/distilling/idea/material/light-rum-wort` | clearly sweet · faintly of sugar | faintly of sugar | delicious (0.89) | sugar 120mg, water 880000mg |
| aperitivo `/trade/distilling/idea/material/spirit/aperitivo` | overpoweringly bitter, clearly sweet · clearly of herbal | faintly of herbal | good (0.36) | Contains: alcohol 2.6mg |
| bitter liqueur `/trade/distilling/idea/material/spirit/bitter-liqueur` | overpoweringly bitter, clearly sweet · clearly of herbal | faintly of herbal | good (0.36) | Contains: alcohol 5.9mg |
| aromatic bitters `/trade/distilling/idea/material/spirit/bitters` | overpoweringly bitter, clearly sweet · clearly of herbal | faintly of herbal | good (0.36) | Contains: alcohol 0.7mg |
| blended whisky `/trade/distilling/idea/material/spirit/blended-whisky` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| brandy `/trade/distilling/idea/material/spirit/brandy` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| house gin `/trade/distilling/idea/material/spirit/gin` | barely bitter · clearly of wood | clearly of wood | good (0.42) | Contains: alcohol 19mg |
| grain spirit `/trade/distilling/idea/material/spirit/grain-new-make` | barely bitter · clearly of alcohol | clearly of alcohol | delicious (0.61) | Contains: alcohol 30mg |
| grain whisky `/trade/distilling/idea/material/spirit/grain-whisky` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| grappa `/trade/distilling/idea/material/spirit/grappa` | barely bitter · clearly of alcohol | clearly of alcohol | delicious (0.61) | Contains: alcohol 20mg |
| neutral spirit `/trade/distilling/idea/material/spirit/neutral-spirit` | barely bitter · clearly of alcohol | clearly of alcohol | delicious (0.61) | Contains: alcohol 22mg |
| new-make spirit `/trade/distilling/idea/material/spirit/new-make` | barely bitter · clearly of alcohol | clearly of alcohol | delicious (0.61) | Contains: alcohol 30mg |
| orange liqueur `/trade/distilling/idea/material/spirit/orange-liqueur` | strongly sweet, faintly bitter · clearly of orange | clearly of orange | delicious (0.71) | Contains: alcohol 6.3mg |
| dark rum `/trade/distilling/idea/material/spirit/rum-dark` | barely bitter, barely sweet · faintly of sugar | faintly of sugar | good (0.57) | Contains: alcohol 19mg |
| light rum `/trade/distilling/idea/material/spirit/rum-light` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| tequila `/trade/distilling/idea/material/spirit/tequila` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| vodka `/trade/distilling/idea/material/spirit/vodka` | barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.81) | Contains: alcohol 19mg |
| whiskey `/trade/distilling/idea/material/spirit/whiskey` | barely bitter · clearly of alcohol | faintly of alcohol | delicious (0.71) | Contains: alcohol 19mg |
| wash `/trade/distilling/idea/material/wash` | faintly sour, barely sweet · faintly of grain | faintly of grain | delicious (0.87) | Contains: alcohol 63mg |
| alum liquor `/trade/dyeing/idea/material/alum-liquor` | barely of sour | barely of sour | good (0.60) | — |
| cherry `/trade/farming/idea/material/cherry` | clearly sweet, clearly sour · faintly of cherry | faintly of cherry | delicious (0.86) | water 820000mg, sugar 130000mg, vitamin-c 70mg |
| cranberry `/trade/farming/idea/material/cranberry` | strongly sour, faintly bitter · faintly of fruit | barely of fruit | indifferent (-0.00) | water 870000mg, sugar 40000mg, vitamin-c 130mg |
| grape `/trade/farming/idea/material/grape` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | water 810000mg, sugar 160000mg, vitamin-c 30mg |
| grapefruit `/trade/farming/idea/material/grapefruit` | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | water 880000mg, sugar 70000mg, vitamin-c 310mg |
| juniper `/trade/farming/idea/material/juniper` | strongly bitter · faintly of wood | faintly of wood | indifferent (0.14) | water 500000mg, fibre 100000mg |
| dandelion root `/trade/farming/idea/material/kok-saghyz-root` | clearly bitter · barely of earth | barely of earth | indifferent (0.08) | water 750000mg, carb 150000mg, protein 20000mg |
| lemon `/trade/farming/idea/material/lemon` | overpoweringly sour · faintly of lemon | faintly of lemon | indifferent (0.06) | water 890000mg, sugar 25000mg, vitamin-c 530mg |
| lime `/trade/farming/idea/material/lime` | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.05) | water 880000mg, sugar 17000mg, vitamin-c 290mg |
| mint `/trade/farming/idea/material/mint` | faintly bitter · clearly of mint | clearly of mint | good (0.30) | water 790000mg, sugar 20000mg, vitamin-c 310mg, fibre 80000mg |
| olive `/trade/farming/idea/material/olive` | overpoweringly bitter, clearly salty · faintly of oil | barely of oil | good (0.20) | water 750000mg, fat 110000mg, fibre 32000mg |
| orange `/trade/farming/idea/material/orange` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | water 870000mg, sugar 90000mg, vitamin-c 530mg |
| blubber `/trade/fishing/idea/material/blubber` | clearly of flesh | clearly of flesh | delicious (0.88) | water 250000mg, protein 40000mg, fat 700000mg |
| birch syrup `/trade/forestry/idea/material/birch-syrup` | overpoweringly sweet · clearly of sugar | faintly of sugar | delicious (0.90) | sugar 660000mg, water 320000mg |
| maple strike `/trade/forestry/idea/material/maple-strike` | overpoweringly sweet · clearly of sugar | faintly of sugar | delicious (0.89) | sugar 660000mg, water 320000mg |
| maple sugar `/trade/forestry/idea/material/maple-sugar` | overpoweringly sweet · faintly of sugar | faintly of sugar | delicious (0.87) | sugar 980000mg |
| maple syrup `/trade/forestry/idea/material/maple-syrup` | overpoweringly sweet · clearly of sugar | faintly of sugar | delicious (0.89) | sugar 660000mg, water 320000mg |
| grapefruit juice `/trade/hospitality/idea/material/grapefruit-juice` | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | — |
| lemon juice `/trade/hospitality/idea/material/lemon-juice` | overpoweringly sour · clearly of lemon | clearly of lemon | indifferent (0.08) | — |
| lime juice `/trade/hospitality/idea/material/lime-juice` | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.04) | — |
| orange juice `/trade/hospitality/idea/material/orange-juice` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | — |
| green malt `/trade/malting/idea/material/green-malt` | clearly sweet · faintly of grain | faintly of grain | delicious (0.83) | water 430000mg, carb 420000mg, protein 70000mg, fat 12000mg, sugar 60mg |
| steeped barley `/trade/malting/idea/material/steeped-barley` | barely sweet · barely of grain | barely of grain | delicious (0.84) | water 420000mg, carb 440000mg, protein 70000mg, fat 12000mg |
| antivenin `/trade/medicine/idea/material/antivenin` | strongly bitter · faintly of herbal | faintly of herbal | indifferent (0.07) | — |
| grey-draught `/trade/medicine/idea/material/grey-draught` | overpoweringly bitter · clearly of herbal | faintly of herbal | indifferent (-0.09) | Contains: anaesthesia 4mg |
| ward-water `/trade/medicine/idea/material/ward-water` | clearly bitter · faintly of herbal | barely of herbal | good (0.25) | Contains: antibiosis 2mg |
| willow-tea `/trade/medicine/idea/material/willow-tea` | strongly bitter · faintly of herbal | faintly of herbal | indifferent (0.05) | Contains: analgesia 2mg |
| mulberry leaf `/trade/sericulture/idea/material/mulberry-leaf` | faintly bitter, barely sweet · barely of green | barely of green | good (0.57) | — |
| silkworm pupa `/trade/sericulture/idea/material/pupa` | clearly umami · faintly of animal | faintly of animal | revolting (-0.60) | — |
| silk-gland `/trade/sericulture/idea/material/silk-gland` | faintly umami · faintly of flesh | faintly of flesh | delicious (0.98) | water 740000mg, protein 170000mg, fat 50000mg, carb 20000mg |
| blackstrap `/trade/sugar/idea/material/blackstrap` | strongly sweet · clearly of sugar | faintly of sugar | delicious (0.77) | sugar 480000mg, water 500000mg |
| burnt sugar `/trade/sugar/idea/material/burnt-sugar` | strongly sweet · clearly of sugar | clearly of sugar | revolting (-0.60) | sugar 480000mg, water 500000mg |
| cane juice `/trade/sugar/idea/material/cane-juice` | strongly sweet · faintly of green | barely of green | delicious (0.98) | sugar 480000mg, water 500000mg |
| sugar cane `/trade/sugar/idea/material/cane-stalk` | clearly sweet · barely of green | barely of green | delicious (0.99) | sugar 140000mg, water 700000mg |
| cane syrup `/trade/sugar/idea/material/cane-syrup` | strongly sweet · faintly of sugar | faintly of sugar | delicious (1.00) | sugar 480000mg, water 500000mg |
| caramel `/trade/sugar/idea/material/caramel` | strongly sweet · clearly of sugar | clearly of sugar | delicious (0.85) | sugar 480000mg, water 500000mg |
| loaf sugar `/trade/sugar/idea/material/loaf-sugar` | overpoweringly sweet | — | delicious (0.74) | sugar 995000mg |
| molasses `/trade/sugar/idea/material/molasses` | strongly sweet · clearly of sugar | faintly of sugar | delicious (0.77) | sugar 480000mg, water 500000mg |
| raw liquor `/trade/sugar/idea/material/raw-liquor` | strongly sweet · faintly of sugar | barely of sugar | delicious (1.00) | sugar 480000mg, water 500000mg |
| raw sugar `/trade/sugar/idea/material/raw-sugar` | overpoweringly sweet, barely bitter · barely of sugar | barely of sugar | delicious (0.82) | sugar 960000mg, water 30000mg |
| skimmings `/trade/sugar/idea/material/skimmings` | clearly sweet · faintly of sugar | faintly of sugar | delicious (1.00) | sugar 150000mg, water 800000mg |
| strike `/trade/sugar/idea/material/strike` | strongly sweet · faintly of sugar | barely of sugar | delicious (1.00) | sugar 650000mg, water 350000mg |
| dry vermouth `/trade/winemaking/idea/material/dry-vermouth` | clearly sour, clearly bitter, faintly sweet · faintly of alcohol | faintly of alcohol | delicious (0.64) | Contains: alcohol 7mg |
| honey must `/trade/winemaking/idea/material/honey-must` | strongly sweet · clearly of honey | faintly of honey | delicious (1.00) | sugar 200mg, water 800000mg |
| mead `/trade/winemaking/idea/material/mead` | faintly sweet, clearly sour · faintly of honey | faintly of honey | delicious (0.93) | alcohol 11000mg, sugar 30mg, water 860000mg |
| red wine `/trade/winemaking/idea/material/red` | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | Contains: alcohol 14mg |
| red must `/trade/winemaking/idea/material/red-must` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (0.92) | sugar 220mg, water 780000mg |
| sparkling wine `/trade/winemaking/idea/material/sparkling` | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | Contains: alcohol 12mg |
| sweet vermouth `/trade/winemaking/idea/material/sweet-vermouth` | strongly sweet, clearly sour, clearly bitter · faintly of alcohol | faintly of alcohol | delicious (0.69) | Contains: alcohol 7mg |
| white wine `/trade/winemaking/idea/material/white` | clearly sour, barely bitter · faintly of alcohol | faintly of alcohol | delicious (0.72) | sugar 20mg, water 860000mg · Contains: alcohol 13mg |
| white must `/trade/winemaking/idea/material/white-must` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (0.92) | sugar 200mg, water 800000mg |
| wine vinegar `/trade/winemaking/idea/material/wine-vinegar` | overpoweringly sour · strongly of sour | strongly of sour | unpleasant (-0.45) | — |

## How it was read

Every input was pinned.

**Recipes read as not food (111):** adze-blade, armchair, assay-kit, axe-haft, axe-head, bailer, barbell, bed, belt-knife, billhook, billhook-blade, bloomery-iron, bone-meal, boot-upper, bow-stave, breastplate, bristle, brush, brush-handle, candle, carburize-steel, case-half, cask, cask-head, cast-bar, cast-pig-iron, cook-pot, copper-kettle, crossguard, croze, cushion, dagger, dandelion-latex, dowel, drawknife, drawknife-blade, driver, drop-spindle, dry-cask, felling-axe, fire-poker, flail, flail-head, flush-valve, frame, frame-bar, froe, froe-blade, gauging-rod, grog, handle, hive-frame, hoop, hunting-bow, inshave, lantern, lantern-body, lead-pipe, lead-white, leather-boots, leather-jerkin, leg, liner, linseed-oil, mace, mace-head, mail-hauberk, mallet, mattress, melt-wax, miners-dial, mouldboard, packing, peg, pick, pick-haft, pick-head, pinch-bar, plough, plough-beam, plough-share, plough-stilt, pommel, pressure-gauge, rail, render-blubber, riven-blank, rivet, salt-hide, shield, shield-boss, shovel, slack-barrel, sledge, smelt-copper, smiths-hammer, sole, spear, spear-head, spear-shaft, spindle-shaft, stave, straight-haft, sword, sword-blade, table-knife, timber-set, tongs, warhammer, warhammer-head, yellow-ochre.
