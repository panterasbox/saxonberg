# Flavor census — after-w9

Written by `FLAVOR_CENSUS=<stage> pnpm -C packages/server flavor-census` (`packages/server/scripts/flavor-census.ts`, whose header says what
is held fixed). One taster, not hungry, never having eaten anything; one plain making of each recipe from pinned inputs.
Taste words are what `taste` says, the smell column is what `smell` says, the number beside the liking runs from −1 to 1
and is never shown to a player. The last column is the nutrition label for the whole making, then what ONE sitting of it feeds,
in points of each stock out of 100: three plain meals a day are 24 points of food each.

26 of 26 bar lines · 19 plated dishes · 43 other food recipes · 188 food materials · 2 that could not be made.

## The bar's menu

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Martini** `martini` | 0.06 L gin, 0.01 L dry-vermouth, garnish olive | barely bitter, barely sour, burning on the way down · clearly of wood | faintly of wood | delicious (0.67) | water 8580mg · Contains: alcohol 25.9mg — feeds 1 water |
| **Gin & tonic** `gin-tonic` | 0.05 L gin, 0.15 L tonic, garnish lime | clearly sweet, faintly bitter, faintly fizzy · faintly of wood | barely of wood | delicious (0.79) | water 132000mg, sugar 12400mg · Contains: alcohol 14.9mg — feeds 9 food, 17 water |
| **Negroni** `negroni` | 0.03 L gin, 0.03 L sweet-vermouth, 0.03 L bitter-liqueur, garnish orange | strongly bitter, clearly sweet, faintly sour, warming · faintly of herbal | faintly of orange | delicious (0.74) | water 24900mg · Contains: alcohol 21.2mg — feeds 3 water |
| **Tom Collins** `tom-collins` | 0.05 L gin, 0.03 L lemon-juice, 0.02 L simple-syrup, 0.1 L soda-water | clearly sour, clearly sweet, faintly fizzy · faintly of wood | barely of wood | delicious (0.98) | water 131000mg, sugar 12800mg, vitamin-c 11.2mg · Contains: alcohol 14.7mg — feeds 9 food, 17 water, 3 vitamin c |
| **Gimlet** `gimlet` | 0.06 L gin, 0.02 L lime-juice, 0.02 L simple-syrup | clearly sweet, strongly sour, warming · faintly of wood | faintly of wood | delicious (0.79) | water 29100mg, sugar 12300mg, vitamin-c 5.67mg · Contains: alcohol 17.4mg — feeds 9 food, 4 water, 2 vitamin c |
| **Vodka soda** `vodka-soda` | 0.05 L vodka, 0.15 L soda-water, garnish lime | fizzy · faintly of alcohol | barely of citrus | delicious (1.00) | water 144000mg · Contains: alcohol 15.2mg — feeds 18 water |
| **Moscow mule** `moscow-mule` | 0.05 L vodka, 0.015 L lime-juice, 0.12 L ginger-beer | clearly sweet, clearly sour, faintly fizzy · faintly of ginger | barely of ginger | delicious (1.00) | water 118000mg, sugar 10800mg, vitamin-c 4.34mg · Contains: alcohol 14.8mg — feeds 8 food, 15 water, 1 vitamin c |
| **Cosmopolitan** `cosmopolitan` | 0.045 L vodka, 0.015 L orange-liqueur, 0.03 L cranberry-juice, 0.015 L lime-juice | strongly sour, clearly sweet, warming · faintly of alcohol | faintly of orange | delicious (0.90) | water 39000mg, sugar 3790mg, vitamin-c 4.42mg · Contains: alcohol 18.1mg — feeds 3 food, 5 water, 1 vitamin c |
| **Screwdriver** `screwdriver` | 0.05 L vodka, 0.15 L orange-juice | clearly sweet, clearly sour · faintly of orange | barely of alcohol | delicious (1.00) | water 128000mg, sugar 12200mg · Contains: alcohol 14.8mg — feeds 9 food, 16 water |
| **Old fashioned** `old-fashioned` | 0.06 L blended-whisky, 0.005 L sugar, 0.002 L bitters, garnish orange | clearly sweet, faintly bitter, warming · faintly of alcohol | faintly of orange | delicious (0.73) | sugar 7620mg · Contains: alcohol 18.8mg — feeds 5 food |
| **Whiskey sour** `whiskey-sour` | 0.06 L blended-whisky, 0.03 L lemon-juice, 0.02 L simple-syrup | strongly sour, clearly sweet, warming · faintly of alcohol | barely of lemon | delicious (0.96) | water 38000mg, sugar 12600mg, vitamin-c 11.1mg · Contains: alcohol 17.5mg — feeds 9 food, 5 water, 3 vitamin c |
| **Manhattan** `manhattan` | 0.06 L blended-whisky, 0.03 L sweet-vermouth, 0.002 L bitters, garnish cherry | clearly sweet, faintly bitter, faintly sour, burning on the way down · faintly of alcohol | faintly of alcohol | delicious (0.80) | water 25900mg · Contains: alcohol 26.2mg — feeds 3 water |
| **Whiskey ginger** `whiskey-ginger` | 0.05 L blended-whisky, 0.15 L ginger-beer | clearly sweet, faintly fizzy · faintly of ginger | barely of ginger | delicious (1.00) | water 131000mg, sugar 13100mg · Contains: alcohol 14.8mg — feeds 9 food, 17 water |
| **Daiquiri** `daiquiri` | 0.06 L rum-light, 0.025 L lime-juice, 0.015 L simple-syrup | strongly sour, clearly sweet, warming · faintly of alcohol | faintly of alcohol | delicious (0.83) | water 30800mg, sugar 9480mg, vitamin-c 7.19mg · Contains: alcohol 17.7mg — feeds 7 food, 4 water, 2 vitamin c |
| **Mojito** `mojito` | 1 × mint, 1 × lime, 0.005 L sugar, 0.05 L rum-light, 0.1 L soda-water | strongly sour, faintly sweet, faintly fizzy, faintly cool · faintly of alcohol | barely of alcohol | delicious (0.87) | sugar 5930mg, water 106000mg, vitamin-c 14mg, fibre 256mg · Contains: alcohol 10.1mg — feeds 4 food, 13 water, 4 vitamin c |
| **Dark & stormy** `dark-and-stormy` | 0.05 L rum-dark, 0.15 L ginger-beer, garnish lime | clearly sweet, faintly fizzy · faintly of ginger | barely of ginger | delicious (1.00) | water 131000mg, sugar 13100mg · Contains: alcohol 14.8mg — feeds 9 food, 17 water |
| **Cuba libre** `cuba-libre` | 0.05 L rum-light, 0.15 L cola, garnish lime | clearly sweet, barely bitter, barely sour, faintly fizzy · faintly of alcohol | barely of alcohol | delicious (0.99) | water 130000mg, sugar 15300mg · Contains: alcohol 14.8mg — feeds 11 food, 16 water |
| **Margarita** `margarita` | 0.05 L tequila, 0.02 L orange-liqueur, 0.02 L lime-juice | strongly sour, clearly sweet, warming · faintly of alcohol | faintly of alcohol | delicious (0.79) | water 18000mg, sugar 337mg, vitamin-c 5.95mg · Contains: alcohol 21.3mg — feeds 2 water, 2 vitamin c |
| **Paloma** `paloma` | 0.05 L tequila, 0.15 L grapefruit-soda, 0.01 L lime-juice, garnish lime | clearly sweet, clearly sour, faintly fizzy · faintly of alcohol | barely of citrus | delicious (0.96) | water 140000mg, sugar 13300mg, vitamin-c 2.89mg · Contains: alcohol 14.8mg — feeds 9 food, 18 water, 1 vitamin c |
| **Aperol spritz** `aperol-spritz` | 0.06 L aperitivo, 0.09 L sparkling, 0.03 L soda-water, garnish orange | strongly bitter, faintly sweet, faintly sour, fizzy · faintly of alcohol | faintly of orange | delicious (0.74) | water 101000mg · Contains: alcohol 11.7mg — feeds 13 water |
| **Coffee** `coffee` | 0.25 L coffee | strongly bitter, faintly sour · clearly of coffee | clearly of coffee | indifferent (0.06) | water 235000mg, caffeine 95mg — feeds 30 water |
| **Pint** `pint` | 0.5 L ale | clearly bitter, barely sweet, barely sour · clearly of alcohol | faintly of alcohol | good (0.27) | carb 6180mg, sugar 3750mg, water 437000mg · Contains: alcohol 13.2mg — feeds 6 food, 44 water |
| **Glass of red** `glass-of-red` | 0.15 L red | clearly sour, faintly dry, warming · faintly of alcohol | faintly of alcohol | delicious (0.75) | water 124000mg · Contains: alcohol 13.4mg — feeds 16 water |
| **Glass of white** `glass-of-white` | 0.15 L white | clearly sour, barely bitter, warming · faintly of alcohol | faintly of alcohol | delicious (0.77) | sugar 2880mg, water 123000mg · Contains: alcohol 12.4mg — feeds 2 food, 15 water |
| **Glass of sparkling** `glass-of-sparkling` | 0.15 L sparkling | clearly sour, fizzy, warming · faintly of alcohol | faintly of alcohol | delicious (0.83) | water 124000mg · Contains: alcohol 11.5mg — feeds 16 water |
| **Soft drink** `soft-drink` | 0.2 L cola | clearly sweet, faintly bitter, fizzy · faintly of spice | barely of spice | delicious (0.90) | water 169000mg, sugar 20000mg — feeds 14 food, 21 water |

## Plated dishes

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Baked Custard** `baked-custard` | 2 × egg, 0.4 L milk | faintly sweet, barely umami, faintly rich · faintly of milk | faintly of milk | delicious (0.98) | fat 20100mg, protein 21600mg, sugar 14900mg, water 337000mg — feeds 40 food, 40 water, 34 protein |
| **Boiled Roots** `boiled-roots` | 0.4 L water, 2 × root-vegetables | faintly sweet · faintly of vegetables | faintly of vegetables | delicious (0.83) | water 364000mg, carb 25500mg, protein 3600mg, fat 600mg — feeds 18 food, 44 water, 6 protein |
| **Clear Broth** `clear-broth` | 0.6 L water, 1 × stew-meat | faintly umami · faintly of cooked meat | faintly of cooked meat | delicious (0.80) | water 352000mg, protein 32000mg, fat 14400mg — feeds 22 food, 42 water, 50 protein |
| **Creamed Mash** `creamed-mash` | 1 × root-vegetables, 0.2 L milk, 0.05 L tallow | clearly sweet, faintly rich · faintly of vegetables | faintly of vegetables | delicious (0.94) | fat 24800mg, protein 6580mg, sugar 4650mg, water 333000mg, carb 24000mg — feeds 56 food, 40 water, 10 protein |
| **Crisp-Fried Cutlet** `crisp-fried-cutlet` | 0.08 L tallow, 1 × stew-meat | clearly umami, barely bitter, rich · clearly of roast meat | clearly of roast meat | delicious (0.81) | fat 79600mg, water 208000mg, protein 59300mg — feeds 63 food, 25 water, 49 protein |
| **Fine Roast** `fine-roast` | 1 × prime-cut | clearly umami, faintly bitter, faintly rich · clearly of roast meat | clearly of roast meat | delicious (0.71) | water 280000mg, protein 80000mg, fat 36000mg — feeds 54 food, 34 water, 56 protein |
| **Hearth Roast** `hearth-roast` | 1 × stew-meat | clearly umami, barely bitter, faintly rich · clearly of roast meat | faintly of roast meat | delicious (0.78) | water 280000mg, protein 80000mg, fat 36000mg — feeds 54 food, 34 water, 56 protein |
| **Hearty Stew** `hearty-stew` | 0.5 L water, 2 × root-vegetables, 1 × stew-meat | faintly sweet, barely umami · faintly of cooked meat | faintly of cooked meat | delicious (0.79) | water 350000mg, carb 19400mg, protein 18000mg, fat 7310mg — feeds 24 food, 42 water, 28 protein |
| **Pan-Fried Roots** `pan-fried-roots` | 0.05 L tallow, 2 × root-vegetables | clearly sweet, barely bitter · clearly of roast vegetables | faintly of roast vegetables | delicious (0.83) | fat 13200mg, water 297000mg, carb 28700mg, protein 4050mg — feeds 39 food, 36 water, 6 protein |
| **Roasted Roots** `roasted-roots` | 2 × root-vegetables | clearly sweet · faintly of roast vegetables | faintly of roast vegetables | delicious (0.79) | water 352000mg, carb 34000mg, protein 4800mg, fat 800mg — feeds 24 food, 42 water, 7 protein |
| **Root Mash** `root-mash` | 1 × root-vegetables | clearly sweet · faintly of vegetables | faintly of vegetables | delicious (0.84) | water 308000mg, carb 29800mg, protein 4200mg, fat 700mg — feeds 21 food, 37 water, 7 protein |
| **Salt-Boiled Roots** `salt-boiled-roots` | 0.4 L salt-water, 2 × root-vegetables | clearly salty, faintly sweet · faintly of vegetables | faintly of vegetables | delicious (0.80) | water 262000mg, carb 25300mg, protein 3580mg, fat 596mg · Contains: salt-poisoning 13.9mg — feeds 18 food, 31 water, 6 protein |
| **Sand-Roasted Roots** `sand-roasted-roots` | 1 × sand, 2 × root-vegetables | clearly sweet, barely bitter, barely umami · clearly of roast vegetables | clearly of roast vegetables | delicious (0.79) | water 352000mg, carb 34000mg, protein 4800mg, fat 800mg — feeds 24 food, 42 water, 7 protein |
| **Seared cut** `seared-cut` | 1 × stew-meat | faintly umami, barely bitter, faintly rich · faintly of roast meat | faintly of roast meat | delicious (0.73) | water 280000mg, protein 80000mg, fat 36000mg — feeds 54 food, 34 water, 56 protein |
| **Stewed Orchard Fruit** `stewed-orchard-fruit` | 0.2 L water, 32 × cherry | clearly sweet, clearly sour · faintly of stewed fruit | faintly of stewed fruit | delicious (1.00) | water 315000mg, sugar 25500mg, vitamin-c 13.8mg — feeds 17 food, 38 water, 4 vitamin c |
| **Toasted Cheese** `toasted-cheese` | 1 × lean-loaf, 1 × wheel | clearly salty, faintly sweet, barely bitter · clearly of toast | clearly of toast | delicious (0.85) | carb 130000mg, protein 30200mg, fat 9730mg, sugar 405mg, water 20300mg — feeds 51 food, 2 water, 42 protein |
| **Toasted Ration** `toasted-ration` | 1 × ration-stock | clearly salty, faintly umami, rich · clearly of toast | clearly of toast | delicious (0.71) | water 36000mg, carb 144000mg, protein 45000mg, fat 60000mg — feeds 90 food, 4 water, 42 protein |
| **Warmed-through cut** `warmed-through` | 1 × stew-meat | faintly umami, faintly rich · faintly of flesh | faintly of flesh | delicious (0.62) | water 280000mg, protein 80000mg, fat 36000mg — feeds 54 food, 34 water, 56 protein |
| **Wine-Poached Fruit** `wine-poached-fruit` | 0.4 L red, 38 × cherry | clearly sour, clearly sweet, faintly dry · faintly of alcohol | faintly of alcohol | delicious (0.96) | water 339000mg, sugar 22500mg, vitamin-c 12.1mg · Contains: alcohol 21.3mg — feeds 15 food, 41 water, 3 vitamin c |

## Everything else made to be eaten or drunk, and what goes into it

| what | made from | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|---|
| **Compound gin** `compound-gin` | 0.25 L neutral-spirit, 0.35 L water, 1 × juniper-berries | barely bitter, burning on the way down · clearly of wood | clearly of wood | good (0.58) | water 356000mg, fibre 2930mg · Contains: alcohol 179mg — feeds 30 water |
| **Crush** `crush` | 6 × grape | strongly sweet, clearly sour · faintly of fruit | clearly of fruit | delicious (0.92) | sugar 528000mg, water 2040000mg — feeds 48 food, 37 water |
| **Crushed cane** `crush-cane` | 1 × cane | strongly sweet · faintly of green | faintly of green | delicious (0.98) | sugar 3600000mg, water 18700000mg — feeds 43 food, 40 water |
| **Crush comb** `crush-comb` | 1 × comb | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 640000mg, water 133000mg — feeds 48 food, 8 water |
| **Dark rum wash** `dark-rum-wash` | 4 L blackstrap, 16 L water | clearly sweet · faintly of sugar | clearly of sugar | delicious (0.95) | sugar 2400000mg, water 18500000mg — feeds 30 food, 42 water |
| **Dog bread** `dog-loaf` | 0.5 L bran, 1 × offal, 0.2 L bone-meal, 0.1 L tallow | faintly umami, faintly bitter, rich · faintly of roast meat | faintly of bread | delicious (0.79) | carb 10700mg, protein 33600mg, fibre 21900mg, water 94700mg, fat 43300mg — feeds 11 food, 2 water, 8 protein |
| **Dough** `dough` | 1 L wheat-flour, 0.6 L water, 0.005 L salt | clearly salty · barely of grain | barely of grain | delicious (0.68) | carb 690000mg, protein 78400mg, water 897000mg — feeds 48 food, 24 water, 28 protein |
| **Dry vermouth** `dry-vermouth` | 0.6 L white, 0.12 L neutral-spirit, 1 × juniper-berries | clearly sour, faintly bitter, warming · faintly of alcohol | clearly of alcohol | delicious (0.85) | sugar 11900mg, water 520000mg, fibre 2960mg · Contains: alcohol 138mg — feeds 4 food, 35 water |
| **Enriched dough** `enriched-dough` | 1 L wheat-flour, 0.4 L water, 2 × egg, 0.005 L salt | clearly salty, barely sweet · barely of grain | barely of grain | delicious (0.65) | carb 648000mg, protein 94900mg, water 688000mg, fat 17900mg — feeds 55 food, 21 water, 38 protein |
| **Flatbread** `flatbread` | 0.5 L dough (from dough) | clearly salty, barely sweet · clearly of bread | clearly of bread | delicious (0.71) | carb 215000mg, protein 24400mg, water 279000mg — feeds 48 food, 24 water, 28 protein |
| **Grain mash** `grain-wash-mash` | 3 L wheat-flour, 1 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 1840000mg, water 18800000mg — feeds 24 food, 43 water |
| **Honey must** `honey-must` | 1 L honey, 3 L water | strongly sweet · faintly of honey | faintly of honey | delicious (1.00) | sugar 1140000mg, water 3170000mg — feeds 48 food, 35 water |
| **Kiln malt** `kiln-malt` | 20 L green-malt | clearly sweet · faintly of grain | clearly of grain | delicious (0.76) | water 480000mg, carb 8760000mg, protein 1200000mg, fat 240000mg, sugar 960000mg — feeds 81 food, 2 water, 56 protein |
| **Lager mash** `lager-mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 1700000mg, water 18900000mg — feeds 22 food, 44 water |
| **Lean Loaf** `lean-loaf` | 1 L proofed-dough (from dough) | clearly salty, faintly sweet · clearly of bread | clearly of bread | delicious (0.71) | carb 242000mg, protein 27500mg, water 315000mg — feeds 33 food, 17 water, 19 protein |
| **Light rum wash** `light-rum-wash` | 4 L molasses, 16 L water | clearly sweet · faintly of sugar | clearly of sugar | delicious (0.95) | sugar 2400000mg, water 18500000mg — feeds 30 food, 42 water |
| **Mash** `mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 1800000mg, water 18800000mg — feeds 23 food, 43 water |
| **Milk dough** `milk-dough` | 1 L wheat-flour, 0.6 L milk, 0.005 L salt | clearly salty, faintly sweet · faintly of milk | faintly of milk | delicious (0.84) | carb 680000mg, protein 107000mg, fat 30900mg, sugar 43700mg, water 792000mg — feeds 65 food, 22 water, 38 protein |
| **Pounded salt** `pound-salt` | 1 × salt-crystals | overpoweringly salty | — | revolting (-1.00) | — |
| **Pounded sugar** `pound-sugar` | 1 × sugar-loaf | overpoweringly sweet | — | delicious (0.74) | sugar 12000000mg — feeds 48 food |
| **Pressed grapefruit juice** `press-grapefruit` | 1 × grapefruit | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | water 92700mg, sugar 7730mg, vitamin-c 39.1mg — feeds 5 food, 11 water, 11 vitamin c |
| **Pressed lemon juice** `press-lemon` | 1 × lemon | overpoweringly sour · clearly of lemon | faintly of lemon | indifferent (0.08) | water 37900mg, sugar 1030mg, vitamin-c 16.1mg — feeds 1 food, 4 water, 4 vitamin c |
| **Pressed lime juice** `press-lime` | 1 × lime | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.04) | water 28100mg, sugar 525mg, vitamin-c 9.27mg — feeds 3 water, 3 vitamin c |
| **Press Olive Oil** `press-olive-oil` | 3 × olive | clearly bitter, rich · faintly of oil | faintly of oil | good (0.48) | fat 275000mg — feeds 54 food |
| **Pressed orange juice** `press-orange` | 1 × orange | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | water 72500mg, sugar 6920mg, vitamin-c 41.2mg — feeds 4 food, 8 water, 11 vitamin c |
| **Render Tallow** `render-tallow` | 2 × suet | barely umami, rich · faintly of tallow | faintly of tallow | delicious (0.74) | fat 356000mg, water 1800mg — feeds 72 food |
| **Rennet** `rennet` | 1 × vell, 0.02 L salt, 0.5 L water | strongly salty, faintly sour · faintly of sour | faintly of sour | good (0.35) | water 948000mg, protein 33000mg, fat 5830mg — feeds 3 food, 42 water, 19 protein |
| **Ricotta** `ricotta` | 2 L whey | faintly sweet, faintly rich · faintly of milk | faintly of milk | delicious (1.00) | fat 206000mg, protein 227000mg, sugar 61800mg, water 1520000mg — feeds 68 food, 36 water, 56 protein |
| **Salt-cured cut** `salt-cure` | 1 × stew-meat, 0.2 L salt | strongly salty, faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.22) | water 280000mg, protein 80000mg, fat 36000mg — feeds 51 food, 32 water, 53 protein |
| **Salted wheel** `salt-wheel` | 1 × wheel, 0.3 L salt | strongly salty, clearly sour, rich · clearly of sour | clearly of sour | indifferent (0.18) | fat 240000mg, protein 200000mg, sugar 10000mg, water 500000mg — feeds 22 food, 7 water, 17 protein |
| **Sausage** `sausage` | 2 × stew-meat, 1 × leaf-fat, 1 × casing | faintly umami, rich · faintly of flesh | faintly of flesh | good (0.58) | water 795000mg, protein 220000mg, fat 1460000mg — feeds 69 food, 15 water, 53 protein |
| **Scalded milk** `scald-milk` | 1 L milk | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 35000mg, protein 34000mg, sugar 49400mg, water 896000mg — feeds 33 food, 42 water, 21 protein |
| **Scraped casing** `scrape-casing` | 1 × offal, 0.5 L water | faintly umami, barely bitter · faintly of flesh | faintly of flesh | revolting (-0.62) | water 270000mg, protein 23600mg, fat 4500mg — feeds 6 food, 31 water, 35 protein |
| **Simple syrup** `simple-syrup` | 0.25 L sugar, 0.25 L water | overpoweringly sweet | — | delicious (0.88) | sugar 400000mg, water 250000mg — feeds 48 food, 18 water |
| **Smoked cut** `smoke-cure` | 1 × stew-meat | faintly umami, faintly rich · faintly of smoke | faintly of smoke | good (0.55) | water 280000mg, protein 80000mg, fat 36000mg — feeds 51 food, 32 water, 53 protein |
| **Spin comb** `spin-comb` | 1 × comb | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 838000mg, water 174000mg — feeds 48 food, 8 water |
| **Steep barley** `steep-barley` | 1 × barley, 20 L water | barely sweet · barely of grain | barely of grain | delicious (0.75) | water 6220000mg, carb 5680000mg, protein 817000mg — feeds 48 food, 21 water, 36 protein |
| **Sweet cream** `sweet-cream` | 0.8 L cream, 0.1 L sugar | strongly sweet, rich · faintly of milk | faintly of milk | delicious (1.00) | fat 324000mg, protein 16200mg, sugar 186000mg, water 441000mg — feeds 120 food, 22 water, 10 protein |
| **Sweet vermouth** `sweet-vermouth` | 0.55 L red, 0.12 L neutral-spirit, 1 × juniper-berries, 0.1 L sugar | strongly sweet, clearly sour, warming, faintly dry · faintly of alcohol | clearly of alcohol | delicious (0.93) | water 458000mg, sugar 149000mg, fibre 2800mg · Contains: alcohol 130mg — feeds 48 food, 28 water |
| **Tea** `tea` | 0.25 L tea | strongly bitter, faintly dry · clearly of herbal | clearly of herbal | indifferent (-0.03) | water 237000mg, caffeine 47.5mg — feeds 30 water |
| **Blended whisky** `vat-whisky` | 0.3 L whiskey, 0.45 L grain-whisky | barely bitter, burning on the way down · clearly of alcohol | clearly of alcohol | good (0.56) | Contains: alcohol 238mg |
| **Wash mash** `wash-mash` | 4 L grist, 16 L water | clearly sweet · clearly of grain | clearly of grain | delicious (0.89) | sugar 1900000mg, water 18800000mg — feeds 24 food, 43 water |
| **White crush** `white-crush` | 6 × grape | strongly sweet, clearly sour · faintly of fruit | clearly of fruit | delicious (0.92) | sugar 440000mg, water 1900000mg — feeds 48 food, 38 water |

## The cooked ones, over the fires a kitchen has

Above, every fire held exactly what the recipe asks for. Here nobody touched the damper.

| dish | an oven or a range, vents open (500 K) | a stove (650 K) |
|---|---|---|
| **Baked Custard** | clearly bitter, faintly burnt, faintly sweet, faintly rich · clearly of burning — revolting (-0.60) | clearly bitter, faintly burnt, faintly sweet, faintly rich · clearly of burning — revolting (-0.60) |
| **Black pudding** | insufficient-input (water) | insufficient-input (water) |
| **Boiled Roots** | faintly sweet · faintly of vegetables — delicious (0.83) | faintly sweet · faintly of vegetables — delicious (0.83) |
| **Clear Broth** | faintly umami · faintly of cooked meat — delicious (0.80) | faintly umami · faintly of cooked meat — delicious (0.80) |
| **Creamed Mash** | clearly sweet, barely bitter, barely umami, faintly rich · clearly of roast vegetables — delicious (0.86) | strongly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) |
| **Crisp-Fried Cutlet** | clearly umami, barely bitter, rich · clearly of roast meat — delicious (0.82) | clearly umami, barely bitter, rich · clearly of roast meat — delicious (0.82) |
| **Dog bread** | faintly umami, faintly bitter, rich · faintly of roast meat — delicious (0.80) | strongly bitter, clearly burnt, rich · clearly of burning — revolting (-0.60) |
| **Fine Roast** | clearly umami, faintly bitter, faintly rich · clearly of roast meat — delicious (0.71) | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) |
| **Flatbread** | clearly salty, barely sweet · clearly of bread — delicious (0.71) | strongly bitter, clearly burnt, clearly salty · clearly of burning — revolting (-0.60) |
| **Hearth Roast** | clearly umami, faintly bitter, faintly rich · clearly of roast meat — delicious (0.71) | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) |
| **Hearty Stew** | faintly sweet, barely umami · faintly of cooked meat — delicious (0.79) | faintly sweet, barely umami · faintly of cooked meat — delicious (0.79) |
| **Kiln malt** | clearly sweet · faintly of grain — delicious (0.76) | clearly sweet · faintly of grain — delicious (0.76) |
| **Lean Loaf** | clearly salty, faintly sweet · clearly of bread — delicious (0.72) | strongly bitter, clearly burnt, clearly salty · clearly of burning — revolting (-0.60) |
| **Pan-Fried Roots** | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious (0.76) | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious (0.76) |
| **Render Tallow** | barely umami, rich · faintly of tallow — delicious (0.74) | barely umami, rich · faintly of tallow — delicious (0.74) |
| **Ricotta** | faintly sweet, faintly rich · faintly of milk — delicious (1.00) | faintly sweet, faintly rich · faintly of milk — delicious (1.00) |
| **Roasted Roots** | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious (0.75) | overpoweringly bitter, clearly burnt · clearly of burning — revolting (-0.60) |
| **Root Mash** | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious (0.75) | overpoweringly bitter, clearly burnt · clearly of burning — revolting (-0.60) |
| **Salt-Boiled Roots** | clearly salty, faintly sweet · faintly of vegetables — delicious (0.80) | clearly salty, faintly sweet · faintly of vegetables — delicious (0.80) |
| **Sand-Roasted Roots** | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious (0.75) | overpoweringly bitter, clearly burnt · clearly of burning — revolting (-0.60) |
| **Scalded milk** | clearly sweet · faintly of milk — delicious (1.00) | clearly sweet · faintly of milk — delicious (1.00) |
| **Seared cut** | faintly umami, barely bitter, faintly rich · faintly of roast meat — delicious (0.73) | faintly umami, faintly bitter, faintly rich · clearly of roast meat — delicious (0.70) |
| **Simple syrup** | overpoweringly sweet — delicious (0.88) | overpoweringly sweet — delicious (0.88) |
| **Smoked cut** | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) |
| **Stewed Orchard Fruit** | clearly sweet, clearly sour · faintly of stewed fruit — delicious (1.00) | clearly sweet, clearly sour · faintly of stewed fruit — delicious (1.00) |
| **Toasted Cheese** | clearly salty, faintly sweet, barely bitter · clearly of toast — delicious (0.85) | overpoweringly bitter, clearly burnt, barely salty · clearly of burning — revolting (-0.60) |
| **Toasted Ration** | clearly salty, faintly umami, rich · clearly of toast — delicious (0.71) | overpoweringly bitter, clearly burnt, rich · clearly of burning — revolting (-0.60) |
| **Warmed-through cut** | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) | overpoweringly bitter, clearly burnt, faintly rich · clearly of burning — revolting (-0.60) |
| **Wine-Poached Fruit** | clearly sour, clearly sweet, faintly dry · faintly of alcohol — delicious (0.95) | clearly sour, clearly sweet, faintly dry · faintly of alcohol — delicious (0.95) |

## Could not be made

- **Black pudding** `black-pudding` — insufficient-input (water)
- **Crushed ice** `crush-ice` — no-glass (/trade/bottling/thing/ice-bag)

## Food materials

Each poured alone, 0.4 L in an open vessel. The label is what that holds.

| material | on the tongue · at the back of the nose | to the nose | liking | feeds and contains |
|---|---|---|---|---|
| blend `/platform/idea/material/blend` | warming | — | delicious (1.00) | Contains: alcohol 18mg |
| cooked fare `/platform/idea/material/cooked` | — | — | indifferent (0.00) | water 320000mg, carb 36000mg — feeds 24 food, 38 water |
| bittern `/stuff/idea/material/bulk/bittern` | overpoweringly bitter, overpoweringly salty | — | revolting (-1.00) | — |
| fouled-water `/stuff/idea/material/bulk/fouled-water` | — | — | indifferent (0.00) | water 400000mg · Contains: dysentery 12mg — feeds 48 water |
| ice `/stuff/idea/material/bulk/ice` | — | — | indifferent (0.00) | water 367000mg — feeds 48 water |
| salt water `/stuff/idea/material/bulk/salt-water` | strongly salty | — | indifferent (-0.01) | Contains: salt-poisoning 35mg |
| saltpeter liquor `/stuff/idea/material/bulk/saltpeter-liquor` | — | — | indifferent (0.00) | — |
| tainted-water `/stuff/idea/material/bulk/tainted-water` | — | — | indifferent (0.00) | water 400000mg · Contains: lead 6mg — feeds 48 water |
| urine `/stuff/idea/material/bulk/urine` | clearly of stale urine | clearly of stale urine | revolting (-1.00) | — |
| water `/stuff/idea/material/bulk/water` | — | — | indifferent (0.00) | water 400000mg — feeds 48 water |
| birch sap `/stuff/idea/material/food/birch-sap` | barely sweet · barely of wood | barely of wood | delicious (0.71) | sugar 8080mg, water 392000mg — feeds 5 food, 47 water |
| bread `/stuff/idea/material/food/bread` | clearly salty, faintly sweet · faintly of bread | faintly of bread | delicious (0.74) | carb 56000mg, protein 9520mg — feeds 48 food, 53 protein |
| barley flour `/stuff/idea/material/food/cereal/barley-flour` | barely sweet · barely of grain | barely of grain | delicious (0.67) | carb 178000mg, protein 17500mg — feeds 48 food, 49 protein |
| barley grain `/stuff/idea/material/food/cereal/barley-grain` | barely sweet · barely of grain | barely of grain | delicious (0.79) | carb 181000mg, protein 26000mg — feeds 48 food, 56 protein |
| bran `/stuff/idea/material/food/cereal/bran` | barely bitter · barely of grain | barely of grain | delicious (0.64) | carb 21000mg, protein 15500mg, fibre 43000mg, water 10000mg, fat 4000mg — feeds 72 food, 5 water, 56 protein |
| grist `/stuff/idea/material/food/cereal/grist` | barely sweet · barely of grain | barely of grain | delicious (0.74) | water 9280mg, carb 169000mg, protein 23200mg, fat 4640mg, sugar 18600mg — feeds 81 food, 2 water, 56 protein |
| wheat flour `/stuff/idea/material/food/cereal/wheat-flour` | barely sweet · barely of grain | barely of grain | delicious (0.67) | carb 185000mg, protein 21000mg — feeds 48 food, 56 protein |
| wheat grain `/stuff/idea/material/food/cereal/wheat-grain` | barely sweet · barely of grain | barely of grain | delicious (0.79) | carb 223000mg, protein 39600mg — feeds 48 food, 56 protein |
| dog bread `/stuff/idea/material/food/dog-bread` | faintly umami, barely bitter, faintly rich · faintly of bread | barely of bread | good (0.58) | water 28000mg, carb 168000mg, protein 42000mg, fat 16800mg — feeds 84 food, 5 water, 56 protein |
| collapsed dough `/stuff/idea/material/food/dough/collapsed-dough` | clearly salty, faintly sour · faintly of yeast | faintly of yeast | delicious (0.79) | carb 195000mg, protein 22700mg — feeds 48 food, 34 protein |
| dough `/stuff/idea/material/food/dough/dough` | clearly salty · faintly of yeast | faintly of yeast | delicious (0.74) | carb 211000mg, protein 24200mg — feeds 48 food, 34 protein |
| levain `/stuff/idea/material/food/dough/levain` | clearly sour · clearly of yeast | clearly of yeast | good (0.57) | carb 128000mg, protein 24000mg, water 200000mg — feeds 48 food, 24 water, 37 protein |
| proofed dough `/stuff/idea/material/food/dough/proofed-dough` | clearly salty, faintly sour · faintly of yeast | faintly of yeast | delicious (0.78) | carb 117000mg, protein 13600mg — feeds 48 food, 34 protein |
| egg `/stuff/idea/material/food/egg` | faintly umami, faintly rich · barely of egg | barely of egg | delicious (0.98) | protein 52000mg, fat 43700mg, water 309000mg — feeds 64 food, 36 water, 56 protein |
| ewe's milk `/stuff/idea/material/food/ewe-milk` | clearly sweet, faintly rich · faintly of milk | faintly of milk | delicious (1.00) | fat 29000mg, protein 22800mg, sugar 19900mg, water 337000mg — feeds 55 food, 39 water, 34 protein |
| goat's milk `/stuff/idea/material/food/goat-milk` | faintly sweet · faintly of animal | faintly of animal | indifferent (-0.10) | fat 17000mg, protein 13700mg, sugar 18200mg, water 360000mg — feeds 36 food, 42 water, 21 protein |
| lactic acid `/stuff/idea/material/food/lactic-acid` | overpoweringly sour | — | revolting (-0.97) | — |
| malt `/stuff/idea/material/food/malt` | clearly sweet · faintly of grain | faintly of grain | delicious (0.76) | water 9600mg, carb 175000mg, protein 24000mg, fat 4800mg, sugar 19200mg — feeds 81 food, 2 water, 56 protein |
| maple sap `/stuff/idea/material/food/maple-sap` | faintly sweet · barely of wood | barely of wood | delicious (0.87) | sugar 16200mg, water 386000mg — feeds 11 food, 46 water |
| fish flesh `/stuff/idea/material/food/meat/fish-flesh` | faintly umami, barely salty, faintly rich · faintly of flesh | faintly of flesh | delicious (0.77) | water 300000mg, protein 83200mg, fat 29100mg — feeds 42 food, 35 water, 56 protein |
| gut `/stuff/idea/material/food/meat/gut` | faintly umami · clearly of flesh | faintly of flesh | revolting (-0.60) | water 332000mg, protein 75600mg, fat 8400mg — feeds 12 food, 38 water, 56 protein |
| offal `/stuff/idea/material/food/meat/offal` | faintly umami, faintly bitter · clearly of flesh | faintly of flesh | revolting (-0.60) | water 310000mg, protein 89000mg, fat 17000mg — feeds 24 food, 35 water, 56 protein |
| stew meat `/stuff/idea/material/food/meat/stew-meat` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | delicious (0.60) | water 294000mg, protein 84000mg, fat 37800mg — feeds 54 food, 34 water, 56 protein |
| milk `/stuff/idea/material/food/milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 14000mg, protein 13600mg, sugar 19800mg, water 358000mg — feeds 33 food, 42 water, 21 protein |
| prune `/stuff/idea/material/food/prune` | clearly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | water 132000mg, sugar 167000mg, carb 83600mg, protein 9680mg, fat 1760mg — feeds 98 food, 14 water, 14 protein |
| root vegetable `/stuff/idea/material/food/root-vegetable` | faintly sweet, barely bitter · barely of earth | barely of earth | delicious (0.79) | water 246000mg, carb 23800mg, protein 3360mg, fat 560mg — feeds 24 food, 42 water, 7 protein |
| spoiled ration `/stuff/idea/material/food/spoiled-ration` | clearly salty, clearly sour, rich · faintly of rot | faintly of rot | indifferent (0.15) | water 43200mg, carb 173000mg, protein 54000mg, fat 72000mg · Contains: ptomaine 700mg — feeds 120 food, 6 water, 56 protein |
| trail ration `/stuff/idea/material/food/trail-ration` | clearly salty, faintly umami, rich · barely of smoke | barely of smoke | delicious (0.71) | water 40800mg, carb 163000mg, protein 51000mg, fat 68000mg — feeds 120 food, 6 water, 56 protein |
| rock salt `/stuff/idea/material/mineral/halite` | overpoweringly salty | — | revolting (-1.00) | — |
| salt `/stuff/idea/material/mineral/salt` | overpoweringly salty | — | revolting (-1.00) | — |
| animal fat `/stuff/idea/material/organic/animal-fat` | barely umami, rich · faintly of fat | faintly of fat | good (0.58) | fat 324000mg — feeds 72 food |
| hay `/stuff/idea/material/organic/hay` | faintly sweet · faintly of green | barely of green | delicious (0.78) | water 9600mg, carb 6400mg, protein 5760mg, fat 1280mg — feeds 39 food, 7 water, 56 protein |
| leaf fat `/stuff/idea/material/organic/leaf-fat` | barely umami, rich · faintly of fat | faintly of fat | delicious (0.63) | fat 339000mg, water 18400mg, protein 7360mg — feeds 72 food, 2 water, 12 protein |
| saffron `/stuff/idea/material/organic/saffron` | clearly bitter · clearly of saffron | clearly of saffron | indifferent (0.02) | — |
| blistering draught `/stuff/idea/material/potion/blistering-draught` | faintly of potion | faintly of potion | good (0.53) | — |
| mana draught `/stuff/idea/material/potion/mana-draught` | clearly bitter, faintly sweet · faintly of ozone | faintly of ozone | delicious (0.60) | water 337000mg, sugar 38900mg, carb 38900mg — feeds 48 food, 37 water |
| veiling draught `/stuff/idea/material/potion/veiling-draught` | clearly bitter · faintly of potion | barely of potion | indifferent (0.11) | water 400000mg — feeds 47 water |
| abomasum `/stuff/idea/material/tissue/abomasum` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.43) | water 308000mg, protein 70700mg, fat 20800mg, carb 8320mg — feeds 35 food, 36 water, 56 protein |
| eye `/stuff/idea/material/tissue/eye` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| flesh `/stuff/idea/material/tissue/flesh` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.55) | water 297000mg, protein 80600mg, fat 25400mg — feeds 36 food, 34 water, 56 protein |
| fruit-flesh `/stuff/idea/material/tissue/fruit-flesh` | clearly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | water 296000mg, sugar 38300mg, fiber 6960mg — feeds 29 food, 41 water |
| gonad `/stuff/idea/material/tissue/gonad` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| intestine `/stuff/idea/material/tissue/intestine` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.43) | water 308000mg, protein 70700mg, fat 20800mg, carb 8320mg — feeds 35 food, 36 water, 56 protein |
| kidney `/stuff/idea/material/tissue/kidney` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| muscle `/stuff/idea/material/tissue/muscle` | faintly umami · faintly of flesh | faintly of flesh | good (0.41) | water 318000mg, protein 89000mg, fat 8480mg — feeds 12 food, 36 water, 56 protein |
| belly `/stuff/idea/material/tissue/muscles/belly` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| breast-red `/stuff/idea/material/tissue/muscles/breast-red` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| breast-white `/stuff/idea/material/tissue/muscles/breast-white` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| fish `/stuff/idea/material/tissue/muscles/fish` | faintly umami, barely salty · faintly of flesh | faintly of flesh | delicious (0.70) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| leg `/stuff/idea/material/tissue/muscles/leg` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| loin `/stuff/idea/material/tissue/muscles/loin` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| neck `/stuff/idea/material/tissue/muscles/neck` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| rib `/stuff/idea/material/tissue/muscles/rib` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| shank `/stuff/idea/material/tissue/muscles/shank` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| shoulder `/stuff/idea/material/tissue/muscles/shoulder` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| tenderloin `/stuff/idea/material/tissue/muscles/tenderloin` | faintly umami · faintly of flesh | faintly of flesh | good (0.45) | water 314000mg, protein 84800mg, fat 12700mg — feeds 18 food, 36 water, 56 protein |
| organ `/stuff/idea/material/tissue/organ` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| plant-tissue `/stuff/idea/material/tissue/plant-tissue` | barely sweet, barely bitter · barely of green | barely of green | good (0.50) | water 192000mg, cellulose 28800mg — feeds 38 water |
| swim-bladder `/stuff/idea/material/tissue/swim-bladder` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| udder `/stuff/idea/material/tissue/udder` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 311000mg, protein 71400mg, fat 21000mg, carb 8400mg — feeds 35 food, 36 water, 56 protein |
| clover nectar `/trade/apiculture/idea/material/clover-nectar` | strongly sweet · faintly of floral | faintly of floral | delicious (1.00) | — |
| fermented honey `/trade/apiculture/idea/material/fermented-honey` | overpoweringly sweet, clearly sour · faintly of honey | faintly of honey | delicious (0.94) | water 104000mg, sugar 338000mg, alcohol 26000mg — feeds 48 food, 10 water |
| honey `/trade/apiculture/idea/material/honey` | overpoweringly sweet · faintly of honey | faintly of honey | delicious (0.92) | sugar 466000mg, water 96600mg — feeds 48 food, 8 water |
| cola `/trade/bottling/idea/material/cola` | clearly sweet, faintly bitter, faintly sour, fizzy · faintly of spice | faintly of spice | delicious (0.87) | water 370000mg, sugar 43700mg — feeds 28 food, 43 water |
| cranberry juice `/trade/bottling/idea/material/cranberry-juice` | clearly sour, clearly sweet, faintly bitter, faintly dry · faintly of fruit | faintly of fruit | delicious (0.71) | water 358000mg, sugar 49400mg — feeds 32 food, 42 water |
| ginger beer `/trade/bottling/idea/material/ginger-beer` | clearly sweet, fizzy · faintly of ginger | faintly of ginger | delicious (0.98) | water 374000mg, sugar 37400mg — feeds 24 food, 43 water |
| grapefruit soda `/trade/bottling/idea/material/grapefruit-soda` | clearly sweet, clearly sour, faintly bitter, fizzy · faintly of citrus | faintly of citrus | delicious (0.85) | water 373000mg, sugar 37300mg — feeds 24 food, 43 water |
| orange juice `/trade/bottling/idea/material/orange-juice` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.80) | water 366000mg, sugar 34900mg — feeds 22 food, 42 water |
| soda water `/trade/bottling/idea/material/soda-water` | barely salty, fizzy | — | delicious (0.95) | water 400000mg — feeds 48 water |
| tonic water `/trade/bottling/idea/material/tonic` | clearly sweet, clearly bitter, fizzy · barely of citrus | barely of citrus | delicious (0.69) | water 375000mg, sugar 35000mg — feeds 23 food, 44 water |
| ale `/trade/brewing/idea/material/ale` | clearly bitter, barely sweet, barely sour · clearly of alcohol | faintly of alcohol | good (0.27) | carb 5250mg, sugar 3190mg, water 372000mg · Contains: alcohol 14mg — feeds 6 food, 44 water |
| cask ale `/trade/brewing/idea/material/cask-ale` | clearly bitter, barely sweet, barely sour, faintly fizzy · clearly of alcohol | faintly of alcohol | good (0.37) | water 372000mg, carb 5250mg · Contains: alcohol 4mg — feeds 3 food, 44 water |
| lager `/trade/brewing/idea/material/lager` | clearly bitter, barely sour, barely sweet · faintly of alcohol | faintly of alcohol | good (0.32) | carb 4440mg, water 373000mg · Contains: alcohol 13mg — feeds 3 food, 44 water |
| lager wort `/trade/brewing/idea/material/lager-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 34000mg, water 378000mg — feeds 22 food, 44 water |
| wort `/trade/brewing/idea/material/wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 36000mg, water 376000mg — feeds 23 food, 43 water |
| black pudding `/trade/cooking/idea/material/black-pudding` | clearly salty, faintly umami, rich · clearly of cooked meat | faintly of cooked meat | delicious (0.71) | water 199000mg, protein 59400mg, fat 84800mg, carb 63600mg — feeds 112 food, 23 water, 56 protein |
| casing `/trade/cooking/idea/material/casing` | faintly salty, faintly umami · faintly of flesh | faintly of flesh | unpleasant (-0.20) | water 336000mg, protein 63000mg, fat 12600mg — feeds 18 food, 38 water, 56 protein |
| coffee `/trade/cooking/idea/material/coffee` | strongly bitter, faintly sour · clearly of coffee | clearly of coffee | indifferent (0.06) | water 396000mg, caffeine 160mg — feeds 48 water |
| olive oil `/trade/cooking/idea/material/olive-oil` | clearly bitter, rich · faintly of oil | faintly of oil | good (0.48) | fat 366000mg — feeds 72 food |
| sausage `/trade/cooking/idea/material/sausage` | clearly salty, faintly umami, rich · clearly of cooked meat | faintly of cooked meat | delicious (0.62) | water 208000mg, protein 91500mg, fat 104000mg — feeds 72 food, 24 water, 56 protein |
| simple syrup `/trade/cooking/idea/material/simple-syrup` | overpoweringly sweet · barely of sugar | barely of sugar | delicious (0.95) | sugar 260000mg, water 260000mg — feeds 48 food, 24 water |
| sugar `/trade/cooking/idea/material/sugar` | overpoweringly sweet | — | delicious (0.74) | sugar 639000mg — feeds 48 food |
| tallow `/trade/cooking/idea/material/tallow` | barely umami, rich · faintly of tallow | faintly of tallow | delicious (0.74) | fat 356000mg, water 1800mg — feeds 72 food |
| tea `/trade/cooking/idea/material/tea` | strongly bitter, faintly dry · clearly of herbal | clearly of herbal | indifferent (-0.03) | water 398000mg, caffeine 80mg — feeds 48 water |
| vell `/trade/cooking/idea/material/vell` | strongly sour, clearly salty · faintly of sour | faintly of sour | good (0.58) | water 328000mg, protein 71400mg, fat 12600mg — feeds 18 food, 37 water, 56 protein |
| butter `/trade/dairying/idea/material/butter` | barely salty, barely sweet, rich · faintly of milk | faintly of milk | delicious (0.79) | fat 299000mg, protein 2920mg, water 58300mg — feeds 72 food, 8 water, 5 protein |
| buttermilk `/trade/dairying/idea/material/buttermilk` | clearly sour · faintly of sour | faintly of sour | delicious (0.83) | fat 2060mg, protein 13600mg, sugar 18500mg, water 373000mg — feeds 15 food, 43 water, 21 protein |
| churned cream `/trade/dairying/idea/material/churned-cream` | faintly sweet, rich · faintly of milk | faintly of milk | delicious (1.00) | fat 160000mg, protein 8000mg, sugar 12000mg, water 218000mg — feeds 80 food, 26 water, 12 protein |
| cream `/trade/dairying/idea/material/cream` | faintly sweet, rich · faintly of milk | faintly of milk | delicious (1.00) | fat 160000mg, protein 8000mg, sugar 12000mg, water 218000mg — feeds 80 food, 26 water, 12 protein |
| firm curd `/trade/dairying/idea/material/firm-curd` | clearly sour, barely salty, rich · faintly of sour | faintly of sour | delicious (0.78) | fat 49400mg, protein 45300mg, sugar 6180mg, water 288000mg — feeds 76 food, 34 water, 56 protein |
| hard cheese `/trade/dairying/idea/material/hard-cheese` | clearly salty, clearly umami, rich · clearly of sour | clearly of sour | good (0.43) | fat 144000mg, protein 109000mg, sugar 2180mg, water 166000mg — feeds 73 food, 18 water, 56 protein |
| rennet `/trade/dairying/idea/material/rennet` | clearly of sour | faintly of sour | delicious (0.62) | water 378000mg — feeds 43 water |
| renneted milk `/trade/dairying/idea/material/renneted-milk` | faintly sweet · faintly of milk | faintly of milk | delicious (0.99) | fat 14000mg, protein 13600mg, sugar 19800mg, water 358000mg — feeds 33 food, 42 water, 21 protein |
| ricotta `/trade/dairying/idea/material/ricotta` | faintly sweet, faintly rich · faintly of milk | faintly of milk | delicious (1.00) | fat 41200mg, protein 45300mg, sugar 12400mg, water 305000mg — feeds 68 food, 36 water, 56 protein |
| scalded milk `/trade/dairying/idea/material/scalded-milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 14000mg, protein 13600mg, sugar 19800mg, water 358000mg — feeds 33 food, 42 water, 21 protein |
| skim milk `/trade/dairying/idea/material/skim-milk` | clearly sweet · faintly of milk | faintly of milk | delicious (1.00) | fat 1240mg, protein 14000mg, sugar 20200mg, water 373000mg — feeds 15 food, 43 water, 21 protein |
| soft cheese `/trade/dairying/idea/material/soft-cheese` | clearly sour, clearly salty, rich · clearly of sour | faintly of sour | delicious (0.70) | fat 101000mg, protein 84000mg, sugar 4200mg, water 210000mg — feeds 75 food, 24 water, 56 protein |
| soft curd `/trade/dairying/idea/material/soft-curd` | clearly sour, faintly rich · faintly of sour | faintly of sour | delicious (0.85) | fat 33000mg, protein 33000mg, sugar 8240mg, water 330000mg — feeds 53 food, 38 water, 50 protein |
| sweet cream `/trade/dairying/idea/material/sweet-cream` | strongly sweet, rich · faintly of milk | faintly of milk | delicious (1.00) | fat 144000mg, sugar 82100mg, protein 7340mg, water 197000mg — feeds 120 food, 22 water, 11 protein |
| whey `/trade/dairying/idea/material/whey` | clearly sour, faintly sweet · faintly of sour | faintly of sour | delicious (0.70) | fat 1240mg, protein 3710mg, sugar 19800mg, water 385000mg — feeds 15 food, 45 water, 6 protein |
| yoghurt `/trade/dairying/idea/material/yoghurt` | clearly sour, faintly sweet · faintly of sour | faintly of sour | delicious (0.84) | fat 14000mg, protein 16500mg, sugar 12400mg, water 358000mg — feeds 28 food, 42 water, 25 protein |
| dark rum wash `/trade/distilling/idea/material/dark-rum-wash` | clearly sour, faintly sweet, warming · faintly of sugar | faintly of sugar | delicious (0.82) | water 374000mg · Contains: alcohol 71mg — feeds 44 water |
| dark rum wort `/trade/distilling/idea/material/dark-rum-wort` | clearly sweet · faintly of sugar | faintly of sugar | delicious (0.89) | sugar 48000mg, water 370000mg — feeds 30 food, 42 water |
| distiller's wort `/trade/distilling/idea/material/distillers-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 38000mg, water 375000mg — feeds 24 food, 43 water |
| grain wort `/trade/distilling/idea/material/grain-distillers-wort` | clearly sweet · clearly of grain | faintly of grain | delicious (0.89) | sugar 36800mg, water 376000mg — feeds 24 food, 43 water |
| grain wash `/trade/distilling/idea/material/grain-wash` | faintly sour, barely sweet · faintly of grain | faintly of grain | delicious (0.89) | water 373000mg · Contains: alcohol 63mg — feeds 44 water |
| light rum wash `/trade/distilling/idea/material/light-rum-wash` | clearly sour, faintly sweet, warming · faintly of sugar | faintly of sugar | delicious (0.82) | water 374000mg · Contains: alcohol 71mg — feeds 44 water |
| light rum wort `/trade/distilling/idea/material/light-rum-wort` | clearly sweet · faintly of sugar | faintly of sugar | delicious (0.89) | sugar 48000mg, water 370000mg — feeds 30 food, 42 water |
| aperitivo `/trade/distilling/idea/material/spirit/aperitivo` | overpoweringly bitter, clearly sweet, warming · clearly of herbal | faintly of herbal | good (0.41) | Contains: alcohol 2.6mg |
| bitter liqueur `/trade/distilling/idea/material/spirit/bitter-liqueur` | overpoweringly bitter, clearly sweet, warming · clearly of herbal | faintly of herbal | good (0.40) | Contains: alcohol 5.9mg |
| aromatic bitters `/trade/distilling/idea/material/spirit/bitters` | overpoweringly bitter, clearly sweet, burning on the way down · clearly of herbal | faintly of herbal | good (0.32) | Contains: alcohol 0.7mg |
| blended whisky `/trade/distilling/idea/material/spirit/blended-whisky` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| brandy `/trade/distilling/idea/material/spirit/brandy` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| house gin `/trade/distilling/idea/material/spirit/gin` | barely bitter, burning on the way down · clearly of wood | clearly of wood | good (0.35) | Contains: alcohol 19mg |
| grain spirit `/trade/distilling/idea/material/spirit/grain-new-make` | barely bitter, burning on the way down · clearly of alcohol | clearly of alcohol | good (0.26) | Contains: alcohol 30mg |
| grain whisky `/trade/distilling/idea/material/spirit/grain-whisky` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| grappa `/trade/distilling/idea/material/spirit/grappa` | barely bitter, burning on the way down · clearly of alcohol | clearly of alcohol | good (0.47) | Contains: alcohol 20mg |
| neutral spirit `/trade/distilling/idea/material/spirit/neutral-spirit` | barely bitter, burning on the way down · clearly of alcohol | clearly of alcohol | indifferent (0.14) | Contains: alcohol 22mg |
| new-make spirit `/trade/distilling/idea/material/spirit/new-make` | barely bitter, burning on the way down · clearly of alcohol | clearly of alcohol | good (0.26) | Contains: alcohol 30mg |
| orange liqueur `/trade/distilling/idea/material/spirit/orange-liqueur` | strongly sweet, faintly bitter, burning on the way down · clearly of orange | clearly of orange | delicious (0.66) | Contains: alcohol 6.3mg |
| dark rum `/trade/distilling/idea/material/spirit/rum-dark` | barely bitter, barely sweet, burning on the way down · faintly of sugar | faintly of sugar | good (0.46) | Contains: alcohol 19mg |
| light rum `/trade/distilling/idea/material/spirit/rum-light` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| tequila `/trade/distilling/idea/material/spirit/tequila` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| vodka `/trade/distilling/idea/material/spirit/vodka` | barely bitter, burning on the way down · faintly of alcohol | faintly of alcohol | delicious (0.62) | Contains: alcohol 19mg |
| whiskey `/trade/distilling/idea/material/spirit/whiskey` | barely bitter, burning on the way down · clearly of alcohol | faintly of alcohol | good (0.56) | Contains: alcohol 19mg |
| wash `/trade/distilling/idea/material/wash` | faintly sour, barely sweet · faintly of grain | faintly of grain | delicious (0.89) | water 374000mg · Contains: alcohol 63mg — feeds 44 water |
| alum liquor `/trade/dyeing/idea/material/alum-liquor` | barely of sour | barely of sour | good (0.60) | — |
| cherry `/trade/farming/idea/material/cherry` | clearly sweet, clearly sour · faintly of cherry | faintly of cherry | delicious (0.86) | water 328000mg, sugar 52000mg, vitamin-c 28mg — feeds 35 food, 39 water, 8 vitamin c |
| cranberry `/trade/farming/idea/material/cranberry` | strongly sour, faintly bitter · faintly of fruit | barely of fruit | indifferent (-0.00) | water 331000mg, sugar 15200mg, vitamin-c 49.4mg — feeds 11 food, 42 water, 15 vitamin c |
| grape `/trade/farming/idea/material/grape` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (1.00) | water 324000mg, sugar 64000mg, vitamin-c 12mg — feeds 43 food, 39 water, 3 vitamin c |
| grapefruit `/trade/farming/idea/material/grapefruit` | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | water 334000mg, sugar 26600mg, vitamin-c 118mg — feeds 19 food, 42 water, 35 vitamin c |
| juniper `/trade/farming/idea/material/juniper` | strongly bitter · faintly of wood | faintly of wood | indifferent (0.14) | water 160000mg, fibre 32000mg — feeds 24 water |
| dandelion root `/trade/farming/idea/material/kok-saghyz-root` | clearly bitter · barely of earth | barely of earth | indifferent (0.08) | water 240000mg, carb 48000mg, protein 6400mg — feeds 40 food, 36 water, 12 protein |
| lemon `/trade/farming/idea/material/lemon` | overpoweringly sour · faintly of lemon | faintly of lemon | indifferent (0.06) | water 331000mg, sugar 9300mg, vitamin-c 197mg — feeds 7 food, 43 water, 60 vitamin c |
| lime `/trade/farming/idea/material/lime` | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.05) | water 317000mg, sugar 6120mg, vitamin-c 104mg — feeds 5 food, 42 water, 33 vitamin c |
| mint `/trade/farming/idea/material/mint` | faintly bitter, cool on the tongue · clearly of mint | clearly of mint | indifferent (0.01) | water 126000mg, sugar 3200mg, vitamin-c 49.6mg, fibre 12800mg — feeds 5 food, 38 water, 35 vitamin c |
| olive `/trade/farming/idea/material/olive` | overpoweringly bitter, clearly salty, faintly rich · faintly of oil | barely of oil | good (0.36) | water 315000mg, fat 46200mg, fibre 13400mg — feeds 66 food, 36 water |
| orange `/trade/farming/idea/material/orange` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | water 327000mg, sugar 33800mg, vitamin-c 199mg — feeds 24 food, 42 water, 60 vitamin c |
| blubber `/trade/fishing/idea/material/blubber` | rich · clearly of flesh | faintly of flesh | indifferent (-0.18) | water 93000mg, protein 14900mg, fat 260000mg — feeds 72 food, 12 water, 25 protein |
| birch syrup `/trade/forestry/idea/material/birch-syrup` | overpoweringly sweet · clearly of caramel | faintly of caramel | delicious (0.90) | sugar 351000mg, water 170000mg — feeds 48 food, 15 water |
| maple strike `/trade/forestry/idea/material/maple-strike` | overpoweringly sweet · clearly of caramel | faintly of caramel | delicious (0.89) | sugar 351000mg, water 170000mg — feeds 48 food, 15 water |
| maple sugar `/trade/forestry/idea/material/maple-sugar` | overpoweringly sweet · faintly of caramel | faintly of caramel | delicious (0.87) | sugar 619000mg — feeds 48 food |
| maple syrup `/trade/forestry/idea/material/maple-syrup` | overpoweringly sweet · clearly of caramel | faintly of caramel | delicious (0.89) | sugar 351000mg, water 170000mg — feeds 48 food, 15 water |
| grapefruit juice `/trade/hospitality/idea/material/grapefruit-juice` | strongly sour, clearly sweet, faintly bitter · faintly of citrus | faintly of citrus | good (0.41) | water 371000mg, sugar 30900mg, vitamin-c 157mg — feeds 20 food, 43 water, 43 vitamin c |
| lemon juice `/trade/hospitality/idea/material/lemon-juice` | overpoweringly sour · clearly of lemon | clearly of lemon | indifferent (0.08) | water 379000mg, sugar 10300mg, vitamin-c 161mg — feeds 7 food, 44 water, 44 vitamin c |
| lime juice `/trade/hospitality/idea/material/lime-juice` | overpoweringly sour · faintly of citrus | faintly of citrus | indifferent (-0.04) | water 374000mg, sugar 7000mg, vitamin-c 124mg — feeds 5 food, 44 water, 34 vitamin c |
| orange juice `/trade/hospitality/idea/material/orange-juice` | clearly sweet, clearly sour · faintly of orange | faintly of orange | delicious (0.77) | water 363000mg, sugar 34600mg, vitamin-c 206mg — feeds 22 food, 42 water, 57 vitamin c |
| green malt `/trade/malting/idea/material/green-malt` | clearly sweet · faintly of grain | faintly of grain | delicious (0.83) | water 112000mg, carb 109000mg, protein 18200mg, fat 3120mg, sugar 15600mg — feeds 71 food, 21 water, 44 protein |
| steeped barley `/trade/malting/idea/material/steeped-barley` | barely sweet · barely of grain | barely of grain | delicious (0.84) | water 118000mg, carb 123000mg, protein 19600mg, fat 3360mg — feeds 55 food, 20 water, 44 protein |
| antivenin `/trade/medicine/idea/material/antivenin` | strongly bitter · faintly of herbal | faintly of herbal | indifferent (0.07) | — |
| grey-draught `/trade/medicine/idea/material/grey-draught` | overpoweringly bitter · clearly of herbal | faintly of herbal | indifferent (-0.09) | Contains: anaesthesia 4mg |
| ward-water `/trade/medicine/idea/material/ward-water` | clearly bitter · faintly of herbal | barely of herbal | good (0.25) | Contains: antibiosis 2mg |
| willow-tea `/trade/medicine/idea/material/willow-tea` | strongly bitter · faintly of herbal | faintly of herbal | indifferent (0.05) | Contains: analgesia 2mg |
| mulberry leaf `/trade/sericulture/idea/material/mulberry-leaf` | faintly bitter, barely sweet · barely of green | barely of green | good (0.57) | water 173000mg, cellulose 24000mg — feeds 35 water |
| silkworm pupa `/trade/sericulture/idea/material/pupa` | clearly umami, faintly rich · faintly of animal | faintly of animal | revolting (-0.60) | water 319000mg, protein 58800mg, fat 33600mg — feeds 48 food, 36 water, 56 protein |
| silk-gland `/trade/sericulture/idea/material/silk-gland` | faintly umami, faintly rich · faintly of flesh | faintly of flesh | good (0.52) | water 326000mg, protein 74800mg, fat 22000mg, carb 8800mg — feeds 35 food, 36 water, 56 protein |
| blackstrap `/trade/sugar/idea/material/blackstrap` | strongly sweet · clearly of sugar | faintly of sugar | delicious (0.77) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| burnt sugar `/trade/sugar/idea/material/burnt-sugar` | strongly sweet · clearly of burnt sugar | clearly of burnt sugar | revolting (-0.60) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| cane juice `/trade/sugar/idea/material/cane-juice` | strongly sweet · faintly of green | barely of green | delicious (0.98) | sugar 80000mg, water 415000mg — feeds 43 food, 40 water |
| sugar cane `/trade/sugar/idea/material/cane-stalk` | clearly sweet · barely of green | barely of green | delicious (0.99) | sugar 61600mg, water 308000mg — feeds 37 food, 34 water |
| cane syrup `/trade/sugar/idea/material/cane-syrup` | strongly sweet · faintly of caramel | faintly of caramel | delicious (1.00) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| caramel `/trade/sugar/idea/material/caramel` | strongly sweet · clearly of caramel | clearly of caramel | delicious (0.85) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| loaf sugar `/trade/sugar/idea/material/loaf-sugar` | overpoweringly sweet | — | delicious (0.74) | sugar 633000mg — feeds 48 food |
| molasses `/trade/sugar/idea/material/molasses` | strongly sweet · clearly of sugar | faintly of sugar | delicious (0.77) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| raw liquor `/trade/sugar/idea/material/raw-liquor` | strongly sweet · faintly of sugar | barely of sugar | delicious (1.00) | sugar 240000mg, water 250000mg — feeds 48 food, 24 water |
| raw sugar `/trade/sugar/idea/material/raw-sugar` | overpoweringly sweet, barely bitter · barely of sugar | barely of sugar | delicious (0.82) | sugar 576000mg, water 18000mg — feeds 48 food, 1 water |
| skimmings `/trade/sugar/idea/material/skimmings` | clearly sweet · faintly of caramel | faintly of caramel | delicious (1.00) | sugar 66000mg, water 352000mg — feeds 40 food, 38 water |
| strike `/trade/sugar/idea/material/strike` | strongly sweet · faintly of sugar | barely of sugar | delicious (1.00) | sugar 325000mg, water 175000mg — feeds 48 food, 17 water |
| dry vermouth `/trade/winemaking/idea/material/dry-vermouth` | clearly sour, clearly bitter, faintly sweet, burning on the way down · faintly of alcohol | faintly of alcohol | good (0.41) | water 345000mg · Contains: alcohol 7mg — feeds 42 water |
| honey must `/trade/winemaking/idea/material/honey-must` | strongly sweet · clearly of honey | faintly of honey | delicious (1.00) | sugar 80000mg, water 346000mg — feeds 48 food, 38 water |
| mead `/trade/winemaking/idea/material/mead` | faintly sweet, clearly sour · faintly of honey | faintly of honey | delicious (0.93) | alcohol 4440mg, sugar 12000mg, water 347000mg — feeds 8 food, 41 water |
| red wine `/trade/winemaking/idea/material/red` | clearly sour, faintly dry, warming · faintly of alcohol | faintly of alcohol | delicious (0.75) | water 346000mg · Contains: alcohol 14mg — feeds 42 water |
| red must `/trade/winemaking/idea/material/red-must` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (0.92) | sugar 88000mg, water 340000mg — feeds 48 food, 37 water |
| sparkling wine `/trade/winemaking/idea/material/sparkling` | clearly sour, fizzy, warming · faintly of alcohol | faintly of alcohol | delicious (0.83) | water 346000mg · Contains: alcohol 12mg — feeds 42 water |
| sweet vermouth `/trade/winemaking/idea/material/sweet-vermouth` | strongly sweet, clearly sour, clearly bitter, burning on the way down · faintly of alcohol | faintly of alcohol | delicious (0.68) | water 351000mg · Contains: alcohol 7mg — feeds 42 water |
| white wine `/trade/winemaking/idea/material/white` | clearly sour, barely bitter, warming · faintly of alcohol | faintly of alcohol | delicious (0.77) | sugar 8020mg, water 341000mg · Contains: alcohol 13mg — feeds 5 food, 41 water |
| white must `/trade/winemaking/idea/material/white-must` | strongly sweet, clearly sour · faintly of fruit | faintly of fruit | delicious (0.92) | sugar 80000mg, water 346000mg — feeds 48 food, 38 water |
| wine vinegar `/trade/winemaking/idea/material/wine-vinegar` | overpoweringly sour · strongly of sour | strongly of sour | unpleasant (-0.45) | water 380000mg — feeds 45 water |

## How it was read

Every input was pinned.

**Recipes read as not food (112):** adze-blade, armchair, assay-kit, axe-haft, axe-head, bailer, barbell, bed, belt-knife, billhook, billhook-blade, bloomery-iron, bone-meal, boot-upper, bow-stave, breastplate, bristle, brush, brush-handle, candle, carburize-steel, case-half, cask, cask-head, cast-bar, cast-pig-iron, cook-pot, copper-kettle, crossguard, croze, cushion, dagger, dandelion-latex, dowel, drawknife, drawknife-blade, driver, drop-spindle, dry-cask, felling-axe, fire-poker, flail, flail-head, flush-valve, frame, frame-bar, froe, froe-blade, gauging-rod, grog, handle, hive-frame, hoop, hunting-bow, inshave, lantern, lantern-body, lead-pipe, lead-white, leather-boots, leather-jerkin, leg, liner, linseed-oil, mace, mace-head, mail-hauberk, mallet, mattress, melt-wax, miners-dial, mouldboard, packing, peg, pick, pick-haft, pick-head, pinch-bar, plough, plough-beam, plough-share, plough-stilt, pommel, pressure-gauge, rail, render-blubber, riven-blank, rivet, salt-hide, salted-ice, shield, shield-boss, shovel, slack-barrel, sledge, smelt-copper, smiths-hammer, sole, spear, spear-head, spear-shaft, spindle-shaft, stave, straight-haft, sword, sword-blade, table-knife, timber-set, tongs, warhammer, warhammer-head, yellow-ochre.
