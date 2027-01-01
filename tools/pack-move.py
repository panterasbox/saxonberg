#!/usr/bin/env python3
"""Moves content rows into a pack of their own and rewrites every mention of them: it made `cuisine`.
For the next pack: set NEW and NEW_ROOT, replace the RULES, MERGED and FIXES with that pack's, dry-run, read, apply.

  python3 tools/pack-move.py                    # dry run: changes nothing but its mapping (in the temp folder)
  python3 tools/pack-move.py --census           # the two proposed gates, counted over the tree
  python3 tools/pack-move.py --apply --root DIR # git mv + rewrite, in DIR (a clean checkout)
  python3 tools/pack-move.py --dangling --root DIR # after an apply: what still names an old path

The RULES below decide where each row goes; the mapping is written from them, so a row that
arrived since the last run is picked up. A row a DEFAULT rule caught is printed by name: read
those after every master merge.

What it rewrites: every exact mention of a moved row's path in a tracked text file, whatever it
is for (a citation, `extends:`, a `recipe:` that is a path, a comment, a doc, a baseline), and
every mention of its FILE as `<pack>/content/<path>`. Whole paths only, longest first, so a path
that is the prefix of another is never cut. It does NOT rewrite, and lists instead: a file read
relative to a pack's own root (`content/trade/...`), a folder or a glob that covers moved rows, a
path glued together in code. Bare recipe words (`recipe:tomato-sauce`, `cook pizza`) need no
rewrite: no leaf is renamed, and the run fails if one would be, or if two recipes share a word.

MERGED names a substance defined twice: the second file is deleted and every mention of it becomes the
first. FIXES are single edits in files a person has read (a path built from pieces, a line to drop); each
is skipped, and said so, when its text is no longer there. An apply on a tree that has the pack already
stops and changes nothing.
"""
import argparse, collections, json, os, re, subprocess, sys, tempfile
import yaml

NEW = "cuisine"
NEW_ROOT = "/goods/cuisine"
HERE = os.path.dirname(os.path.abspath(__file__))
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)

# ─── the rules ───────────────────────────────────────────────────────────────────────────────
# What a field grows that nobody eats (ruling 5), and the house plants. Farming keeps these.
NOT_FOOD = {"flax", "flax-seed", "flax-straw", "flax-sheaf", "hemp", "hemp-straw", "hemp-sheaf", "madder",
            "madder-root", "woad", "woad-leaf", "weld", "weld-bundle", "kermes", "kermes-oak", "clover", "hay",
            "hay-stack", "kok-saghyz", "kok-saghyz-root", "dandelion-root", "peace-lily", "snake-plant",
            "dyestuff", "plant", "crate", "basket", "marl", "sheaf", "kind"}
# Recipes that are a trade's technique and make a trade's substance (ruling 7). They stay.
TECHNIQUE = {
    "trade-baking": {"dough", "enriched-dough", "milk-dough"},
    "trade-cooking": {"salt-cure", "smoke-cure", "salted-cabbage", "render-lard", "render-tallow", "scrape-casing",
                      "press-olive-oil"},
    "trade-hospitality": {"press-lemon", "press-lime", "press-orange", "press-grapefruit"},
    "trade-bottling": {"crush-ice", "press-cranberry", "bottle-cola", "bottle-ginger-beer", "bottle-grapefruit-soda",
                       "bottle-soda-water", "bottle-tonic"},
    "trade-brewing": {"mash", "lager-mash"},
    "trade-winemaking": {"crush", "white-crush", "honey-must", "dry-vermouth", "sweet-vermouth"},
    "trade-fishing": {"render-blubber"},
}
# Substances a trade's process or a body yields (rulings 3, 7). They stay with it.
TRADE_SUBSTANCE = {"trade-cooking": {"casing", "lard", "olive-oil", "salted-cabbage", "tallow", "vell"},
                   "trade-baking": {"bread", "dough", "proofed-dough", "collapsed-dough", "levain"}}
# Pieces a carcass gives, named by the body modules, and the meat a cure treats in place.
BODY_PIECE = {"gut", "casing", "vell", "treated-cut"}
GOOD_CLASS = {"/platform/thing/Provision", "/platform/thing/PortionedFood", "/trade/baking/thing/Loaf"}
FRUIT = {"apple", "cherry", "cranberry", "grape", "white-grape", "grapefruit", "lemon", "lime", "olive", "orange",
         "coffee-cherry", "wet-cocoa"}
OILSEED = {"almond", "sesame", "cocoa"}
M = NEW_ROOT + "/idea/material"
T = NEW_ROOT + "/thing"

OLD_FOOD = "/stuff/idea/material/food"

GROUPS = {
    "crop-material": "What a field yields to eat or drink, as a substance|5",
    "crop-kind": "Crop kinds every member of which moves|5",
    "crop-plant": "Food plants|5", "crop-seed": "Their seeds|5", "crop-picked": "What is picked, dug or cut from them|5",
    "crop-crate": "A crate of a crop|5",
    "species": "Crop species and the plant tree above them|hard case 4",
    "dish": "Dishes, loaves, cakes, preserves (the goods)|1, 3", "dish-material": "Substances a food's recipe makes|3, hard case 2",
    "recipe-food": "Recipes for food|3", "recipe-drink": "Recipes for drinks|2, 3",
    "drink": "Filled bottles, cans, coffee and tea|2, 3", "drink-material": "Coffee and tea, brewed|2, hard case 2",
    "larder": "The pantry's sacks|3", "shared-food": "Food rows in the shared packs|1",
    "brakk": "Brakk, all of it but the keg on Market Street|6", "setting": "The Hold's place setting|6, hard case 6",
    "sugar": "Sugar and its sack, to the trade that boils it|3",
}


# A substance defined twice becomes one (ruling 10). The left file goes; every mention of it becomes the right one.
MERGED = {
    # The pressed juice is the thing itself; a carton holds it. Bottling presses no orange anywhere.
    "/trade/bottling/idea/material/orange-juice": "/trade/hospitality/idea/material/orange-juice",
    # A distiller mashes as a brewer does, and mashing is the brewer's craft: brewing runs two mashes that leave it, and
    # needs nothing from distilling, so the arrow points one way. Distilling's own leaving is its stillage.
    "/trade/distilling/idea/material/spent-grain": "/trade/brewing/idea/material/spent-grain",
    "/trade/distilling/thing/spent-grain": "/trade/brewing/thing/spent-grain",  # the same sack, word for word
}

# Single edits a person has read. `new` is final text; a whole old path left in it is still rewritten.
W = "packages/server/src/mud/world/__tests__/"
FT = "packages/content/trade-farming/source/__tests__/"
TF = "packages/content/test-fixtures/source/__tests__/"
HOME = '  { prefix: "/trade/farming/", dir: () => PRODUCE_DIR },\n'
CUISINE_HOME = HOME + '  { prefix: "/goods/cuisine/", dir: () => fileURLToPath(new URL("../../../cuisine/content/goods/cuisine/", import.meta.url)) },\n'
HV = "packages/server/src/mud/world/hearthworks/__tests__/hearthworks-venues.integration.test.ts"
FB = "packages/content/trade-baking/source/__tests__/rows.test.ts"
FR = "packages/content/trade-cooking/source/__tests__/roster.test.ts"
FM = "packages/content/trade-hospitality/source/__tests__/menu.test.ts"
CUISINE_ROWS = f"""/** Every row the {NEW} pack ships, at the path it ships at. */
function cuisineRows(): Row[] {{
  const at = join(CONTENT, '{NEW}', 'content', 'goods');
  return (readdirSync(at, {{ recursive: true }}) as string[])
    .filter((d) => !d.endsWith('.yaml'))
    .flatMap((d) => yamlDir('{NEW}', `goods/${{d}}`, `/goods/${{d}}`))
    // Bread and dough, which cake and noodles extend, are the baking trade's; sugar, in the syrup, is the sugar trade's.
    .concat(...['food', 'food/dough', 'kind'].map((d) => yamlDir('trade-baking', `stuff/idea/material/${{d}}`, `/stuff/idea/material/${{d}}`)))
    .concat(yamlDir('trade-sugar', 'trade/sugar/idea/material', '/trade/sugar/idea/material').filter((r) => r.path.endsWith('/sugar')))
    .concat(yamlDir('trade-sugar', 'trade/sugar/thing', '/trade/sugar/thing').filter((r) => r.path.endsWith('/sugar-sack')));
}}

"""
BARLEY = "content/stuff/idea/material/food/cereal/barley-grain.yaml"
FIXES = [
    # brewing's board names a culture's recipe
    ("packages/content/trade-brewing/content/thing/brewhouse-board.yaml", "    - /trade/brewing/recipes/brakk-mash\n", ""),
    # prose that says spent grain ships twice
    ("packages/content/species-and-names/content/stuff/idea/species/animalia/chordata/mammalia/artiodactyla/suidae/sus/domesticus.yaml",
     "# `spent-grain` ships in BOTH trade-brewing and trade-distilling with\n# nowhere to go.", "# Brewing and distilling both leave `spent-grain`, and it had nowhere\n# to go."),
    ("docs/subsystems/ranching.md", "`spent-grain` ships in two packs with nowhere to go", "brewing and distilling both leave `spent-grain`, with nowhere to go"),
    # tests that build a path, or read a file from the old pack
    ("packages/content/trade-quarrying/source/__tests__/salt.test.ts", "'../../../trade-cooking/', import.meta.url))}content/trade/cooking/thing/package/salt-sack.yaml",
     f"'../../../{NEW}/', import.meta.url))}}content{T}/larder/salt-sack.yaml"),
    (TF + "general-store-content.test.ts", HOME, CUISINE_HOME),
    (TF + "general-store-content.test.ts", "toMatch(/^\\/stuff\\/idea\\/material\\/food\\//)", "toMatch(/^\\/goods\\/cuisine\\/idea\\/material\\//)"),
    (TF + "general-store-standup.integration.test.ts", HOME, CUISINE_HOME),
    ("packages/content/test-fixtures/source/hills/hinkley-hills/__tests__/HinkleyHills.test.ts", "/trade/farming/thing/crop/", f"{T}/crop/"),
    (FT + "larder.test.ts", "['trade-farming', 'base-library', 'trade-forestry']", f"['{NEW}', 'trade-farming', 'base-library', 'trade-forestry']"),
    (FT + "larder.test.ts", "join(PACKS, 'trade-farming', 'content', path)", f"join(PACKS, '{NEW}', 'content', path)"),
    (FT + "larder.test.ts", "/trade/farming/thing/plant/", f"{T}/plant/"),
    (FT + "larder.test.ts", "`${FARM}/${other}`", f"`{M}/${{other}}`"),
    (FT + "larder.test.ts", "['cocoa',", "['oilseed/cocoa',"),
    (FT + "curing.test.ts", "'spice/tea-leaf', 'coffee-cherry', 'coffee-bean']) shipped(`${FARM}/${row}`)", f"'spice/tea-leaf', 'fruit/coffee-cherry', 'coffee-bean']) shipped(`{M}/${{row}}`)"),
    (FT + "fiber-and-dye-rows.test.ts", 'data(join(FARMING, "thing", "plant", "carrot.yaml"))', f'data(join(here, "..", "..", "..", "{NEW}", "content", "goods", "cuisine", "thing", "plant", "carrot.yaml"))'),
    ("packages/content/test-fixtures/source/__tests__/fishing-content.test.ts", "expect(tackle).toHaveLength(10);", "expect(tackle).toHaveLength(9);"),
    (FT + "produce-nutrition.test.ts", 'join(here, "..", "..", "content", "trade", "farming", "idea", "material")', f'join(here, "..", "..", "..", "{NEW}", "content", "goods", "cuisine", "idea", "material")'),
    (FT + "produce-nutrition.test.ts", '"/trade/farming/idea/material/"', f'"{M}/"'),
    (FT + "produce-nutrition.test.ts", '["orange", "lemon", "lime", "grapefruit"]', '["fruit/orange", "fruit/lemon", "fruit/lime", "fruit/grapefruit"]'),
    (FT + "produce-nutrition.test.ts", '"cherry", "cranberry", "grape", "olive",', '"fruit/cherry", "fruit/cranberry", "fruit/grape", "fruit/olive",'),
    (FT + "produce-nutrition.test.ts", 'data("orange")', 'data("fruit/orange")'),
    (FT + "produce-nutrition.test.ts", 'data("olive")', 'data("fruit/olive")'),
    (FT + "wheat.test.ts", 'const CONTENT = join(here, "..", "..", "content");\nconst FARMING = join(CONTENT, "trade", "farming");',
     f'const CONTENT = join(here, "..", "..", "..", "species-and-names", "content");\nconst CUISINE = join(here, "..", "..", "..", "{NEW}", "content", "goods", "cuisine");'),
    (FT + "wheat.test.ts", 'join(FARMING, ', 'join(CUISINE, '),
    (FT + "wheat.test.ts", 'join(CONTENT, "stuff", "idea", "material", "food", "cereal")', 'join(CUISINE, "idea", "material", "cereal")'),
    (FT + "curing.test.ts", "new URL('../../content', import.meta.url)", f"new URL('../../../{NEW}/content', import.meta.url)"),
    ("packages/content/trade-farming/source/lib/__tests__/rotation.test.ts", "import { readFileSync } from 'fs';", "import { existsSync, readFileSync } from 'fs';"),
    ("packages/content/trade-farming/source/lib/__tests__/rotation.test.ts", "  const doc = parse(readFileSync(fileURLToPath(new URL(rel, CONTENT)), 'utf8')) as {",
     f"  const own = fileURLToPath(new URL(rel, CONTENT));\n  const file = existsSync(own) ? own : fileURLToPath(new URL(`../../../../{NEW}/content/goods/cuisine/${{rel}}`, import.meta.url));\n"
     "  const doc = parse(readFileSync(file, 'utf8')) as {"),
    ("packages/content/trade-sugar/source/__tests__/rows.test.ts", "const rowFile = (path: string): string => join(CONTENT, `${path}.yaml`);",
     f"const rowFile = (path: string): string => join(path.startsWith('/goods/') ? join(HERE, '../../../{NEW}/content') : CONTENT, `${{path}}.yaml`);"),
    ("packages/content/trade-milling/source/__tests__/grind.test.ts", "recipeIn('trade-baking', 'dog-loaf')", f"recipeIn('{NEW}', 'baking/dog-loaf')"),
    *[(FB, a, b) for a, b in (
        ("const RECIPES = join(PACK, 'content', 'recipes');\n", f"const RECIPES = join(PACK, 'content', 'recipes');\nconst CUISINE = join(PACK, '..', '{NEW}', 'content');\nconst FOOD = join(CUISINE, 'goods', 'cuisine', 'thing', 'food');\n"),
        ("  return YAML.parse(\n    readFileSync(join(RECIPES, `${name}.yaml`), 'utf-8'),\n",
         "  const own = join(RECIPES, `${name}.yaml`);\n  return YAML.parse(\n    readFileSync(existsSync(own) ? own : join(CUISINE, 'recipes', 'baking', `${name}.yaml`), 'utf-8'),\n"),
        *[(f"join(BAKING, 'thing', {x})", f"join(FOOD, {x})") for x in ("`${l}.yaml`", "`${name}.yaml`", "'white-loaf.yaml'", "'wholemeal-loaf.yaml'", "'lean-loaf.yaml'")])],
    ("packages/content/trade-cooking/source/__tests__/nose-to-tail.test.ts",
     "  const dir = fileURLToPath(new URL('../../content/recipes/', import.meta.url));\n  const rel = (readdirSync(dir, { recursive: true }) as string[]).find((f) => f === `${id}.yaml` || f.endsWith(`/${id}.yaml`));\n"
     "  if (!rel) throw new Error(`no recipe '${id}'`);\n  const file = `${dir}${rel}`;\n  return YAML.parse(readFileSync(file, 'utf8')) as RecipeRow;\n",
     f"  for (const at of ['../../content/recipes/', '../../../{NEW}/content/recipes/']) {{\n    const dir = fileURLToPath(new URL(at, import.meta.url));\n"
     "    const rel = (readdirSync(dir, { recursive: true }) as string[]).find((f) => f === `${id}.yaml` || f.endsWith(`/${id}.yaml`));\n"
     "    if (rel) return YAML.parse(readFileSync(`${dir}${rel}`, 'utf8')) as RecipeRow;\n  }\n  throw new Error(`no recipe '${id}'`);\n"),
    *[("packages/content/trade-distilling/source/__tests__/distilling.test.ts", a, b) for a, b in (
        ("function rows(dir: string): Row[] {", f"const CUISINE = fileURLToPath(new URL('../../../{NEW}/content{NEW_ROOT}/', import.meta.url));\nfunction rows(dir: string, from = CONTENT, root: string = ROOT): Row[] {{"),
        ("readdirSync(join(CONTENT, dir), {", "readdirSync(join(from, dir), {"), ("readFileSync(join(CONTENT, dir, f), 'utf8')", "readFileSync(join(from, dir, f), 'utf8')"),
        ("path: `${ROOT}/${dir}/", "path: `${root}/${dir}/"),
        ("[...rows('thing'), ...yardRows('thing')]", f"[...rows('thing'), ...rows('thing/drink/spirit-bottle', CUISINE, '{NEW_ROOT}'), ...yardRows('thing')]"))],
    ("packages/content/trade-dairying/source/__tests__/kitchen.test.ts", "expect(recipe('trade-cooking', id)", f"expect(recipe('{NEW}', `hearth/${{id}}`)"),
    # the two suites that seed a store from the shipped rows: cuisine's rows and recipes with the rest
    *[(t, a, b) for t in (FR, FM) for a, b in (
        ("function contentRows(): Row[] {\n  const rows: Row[] = [\n", "function contentRows(): Row[] {\n  const rows: Row[] = [\n    ...cuisineRows(),\n"),)],
    (FR, "function recipeDocs(): StoredDocument[] {\n  const abs = join(CONTENT, 'trade-cooking', 'content', 'recipes');\n",
     CUISINE_ROWS + "function recipeDocs(): StoredDocument[] {\n  return [...recipesOf('trade-cooking', '/trade-cooking'), ...recipesOf('" + NEW + "', '" + NEW_ROOT + "')];\n}\n\n"
     "function recipesOf(pack: string, root: string): StoredDocument[] {\n  const abs = join(CONTENT, pack, 'content', 'recipes');\n"),
    (FR, "getPath: () => `/trade-cooking/recipes/", "getPath: () => `${root}/recipes/"),
    (FM, "function docsOf(pack: string, dir: string): StoredDocument[] {\n", CUISINE_ROWS + "function docsOf(pack: string, dir: string): StoredDocument[] {\n"),
    (FM, "{ 'panterasbox-lounge': '/world/lounge' }", "{ 'panterasbox-lounge': '/world/lounge', " + NEW + ": '" + NEW_ROOT + "' }"),
    (FM, "          ...docsOf('trade-hospitality', 'recipes'),\n", "          ...docsOf('" + NEW + "', 'recipes'),\n          ...docsOf('trade-hospitality', 'recipes'),\n"),
    (FT + "fiber-and-dye-rows.test.ts", 'here, "..", "..", "content", "stuff", "idea", "species",', 'here, "..", "..", "..", "species-and-names", "content", "stuff", "idea", "species",'),
    ("packages/content/trade-hospitality/source/__tests__/menu.test.ts", "/trade/distilling/thing/spirit-bottle/${p}", f"{T}/drink/spirit-bottle/${{p}}"),
    ("packages/content/trade-hospitality/source/__tests__/menu.test.ts", "'cranberry-juice', 'orange-juice', 'ice-bag']) {\n    await stock(`/trade/bottling/thing/${p}`);\n  }\n",
     f"'cranberry-juice', 'orange-juice']) {{\n    await stock(`{T}/drink/mixer-bottle/${{p}}`);\n  }}\n  await stock('/trade/bottling/thing/ice-bag');\n"),
    ("packages/content/trade-hospitality/source/__tests__/menu.test.ts", "/trade/farming/thing/crate/crate-of-${p}", f"{T}/crate/crate-of-${{p}}"),
    (W + "bar-makers.test.ts", "/trade/farming/idea/material/${leaf}", f"{M}/fruit/${{leaf}}"),
    (W + "farming-families.test.ts", "/trade/farming/thing/seed/${key}", f"{T}/seed/${{key}}"),
    (W + "libations-annexes.test.ts", "/trade/distilling/thing/spirit-bottle/${n}", f"{T}/drink/spirit-bottle/${{n}}"),
    (W + "libations-annexes.test.ts", "['lime', 'lemon', 'orange', 'grapefruit', 'kitchen-herb/mint', 'cherry', 'olive', 'cranberry']",
     "['fruit/lime', 'fruit/lemon', 'fruit/orange', 'fruit/grapefruit', 'kitchen-herb/mint', 'fruit/cherry', 'fruit/olive', 'fruit/cranberry']"),
    (W + "libations-annexes.test.ts", "/trade/farming/idea/material/${key}", f"{M}/${{key}}"),
    *[(W + t, a, b) for t in ("malting-chain.test.ts", "whiskey-vertical.test.ts") for a, b in (
        ("const FARMING = join(PACKS, 'trade-farming');", f"const CUISINE = join(PACKS, '{NEW}');"),
        (f"FARMING, '{BARLEY}'", f"CUISINE, 'content{M}/cereal/barley-grain.yaml'"))],
    (W + "malting-chain.test.ts", f"FARMING,\n      '{BARLEY}'", f"CUISINE,\n      'content{M}/cereal/barley-grain.yaml'"),
    (W + "whiskey-run.test.ts", "'trade-hospitality', 'content', 'recipes', 'whiskey-sour.yaml'", f"'{NEW}', 'content', 'recipes', 'cocktail', 'whiskey-sour.yaml'"),
    ("packages/server/src/mud/world/hearthworks/__tests__/hearthworks-props.content.test.ts",
     "'/stuff/thing/items/ration-stock', '/stuff/thing/items/root-vegetables', '/stuff/thing/items/stew-meat', '/stuff/thing/items/wet-log',\n    ]);\n",
     "'/stuff/thing/items/stew-meat', '/stuff/thing/items/wet-log',\n    ]);\n"
     f"    expect([...seen].filter((p) => p.startsWith('{NEW_ROOT}/')).sort()).toEqual([\n      '{T}/larder/kitchen-salt', '{T}/larder/ration-stock', '{T}/larder/root-vegetables',\n    ]);\n"),
    *[(HV, a, b) for a, b in (
        ("content/${pack}/content/recipes/`", f"content/${{pack}}/content/recipes/${{pack === '{NEW}' ? 'hearth/' : ''}}`"),
        ("class TestRoom extends ContainerMixin(Idea) {", f"const CUISINE_MATERIALS = fileURLToPath(\n  new URL('../../../../../../content/{NEW}/content{M}/', import.meta.url),\n);\n\nclass TestRoom extends ContainerMixin(Idea) {{"),
        ("loadPackMaterial(rel: string, platform = false)", "loadPackMaterial(rel: string, platform = false, cuisine = false)"),
        ("`${platform ? PLATFORM_MATERIALS :", "`${cuisine ? CUISINE_MATERIALS : platform ? PLATFORM_MATERIALS :"),
        ("`${platform ? '/platform' :", f"`${{cuisine ? '{NEW_ROOT}' : platform ? '/platform' :"),
        ("loadPackMaterial('food/trail-ration')", "loadPackMaterial('trail-ration', false, true)"),
        ("loadPackMaterial('food/root-vegetable')", "loadPackMaterial('vegetable/root-vegetable', false, true)"))],
    ("packages/server/src/mud/world/lounge/__tests__/bar-serves-its-menu.test.ts",
     "    const root = path.startsWith('/world/lounge/') ? 'panterasbox-lounge' : `trade-${path.split('/')[2]}`;\n    const file = join(PACKS, root, 'content/recipes', `${leaf}.yaml`);\n",
     "    const [, kind, name] = path.split('/');\n"
     "    const root = kind === 'world' ? 'panterasbox-lounge' : kind === 'goods' ? name! : kind === 'culture' ? 'cultures' : `trade-${name}`;\n"
     "    const own = kind === 'world' ? `recipes/${leaf}` : path.split('/').slice(kind === 'culture' ? 2 : 3).join('/');\n"
     "    const file = join(PACKS, root, 'content', `${own}.yaml`);\n"),
    ("packages/server/src/mud/world/hearthworks/__tests__/hearthworks-venues.integration.test.ts", "['trade-smithing', 'trade-cooking', 'trade-hospitality']", f"['trade-smithing', 'trade-cooking', 'trade-hospitality', '{NEW}']"),
    ("packages/wire/tests/food-and-drink.soak.dirty.wire.test.ts", "/trade/farming/thing/seed/${seed}", f"{T}/seed/${{seed}}"),
    ("packages/wire/tests/row-folders.dirty.wire.test.ts", "'trade-farming', 'trade/farming/thing/crate'", f"'{NEW}', 'goods/cuisine/thing/crate'"),
    ("packages/wire/tests/row-folders.dirty.wire.test.ts", "join(CONTENT, 'trade-farming/content')", f"join(CONTENT, '{NEW}/content')"),
    ("packages/wire/tests/row-folders.dirty.wire.test.ts", "'trade/farming/thing/planted-crate-zz.yaml'", "'goods/cuisine/thing/planted-crate-zz.yaml'"),
    ("e2e/tests/row-folders-walk.spec.ts", "/trade/distilling/thing/spirit-bottle/'", f"{T}/drink/spirit-bottle/'"),
    # comments and docs that give a crop's path as their example
    *[(f, f"/trade/farming/thing/{k}/…", f"{T}/{k}/…") for f, k in (
        ("docs/architecture.md", "plant"), ("packages/server/src/mud/lib/husbandry/Growing.ts", "crop"),
        ("packages/server/src/mud/lib/husbandry/Plantable.ts", "plant"), ("packages/server/src/mud/platform/thing/Plant.ts", "seed"))],
]


# Rungs of the plant tree the citruses and the vine climb through, written as the other crops' are (food-and-drink W10,
# W11). They make six folders the address of a rung, which is what keeps lint:folders under its ceiling.
TREE = "/stuff/idea/species/plantae/tracheophyta/magnoliopsida"
RUNGS = {"sapindales": "order", "sapindales/rutaceae": "family", "sapindales/rutaceae/citrus": "genus",
         "vitales": "order", "vitales/vitaceae": "family", "vitales/vitaceae/vitis": "genus"}


def rung_rows(tree):
    """-> {path: text} for each rung nobody has written yet"""
    return {f"{TREE}/{k}": "# A rung of the living tree: a Clade the crops below it climb through. No folk\n# name, so nobody calls a thing by it.\n"
            f"extends: /stuff/idea/species/kind/{rank}\ndata:\n  name: {k.rsplit('/', 1)[-1].capitalize()}\n  parent: {(TREE + '/' + k).rsplit('/', 1)[0]}\n"
            for k, rank in RUNGS.items() if f"{TREE}/{k}" not in tree.rows}


class Tree:
    """Every shipped row and document, by path."""

    def __init__(self, root):
        self.root, self.stale = root, []
        self.files = [f for f in subprocess.check_output(["git", "ls-files"], cwd=root, text=True).split("\n") if f]
        self.roots, self.deps, self.kind_dirs, self.rows = {}, {}, set(), {}
        for f in self.files:
            m = re.match(r"packages/content/([^/]+)/pack\.yaml$", f)
            if m:
                man = yaml.load(self.read(f), Loader=LOADER)
                self.roots[m[1]] = man.get("root") or "/" + m[1]
                pj = json.loads(self.read(f"packages/content/{m[1]}/package.json"))
                self.deps[m[1]] = {d[len("@saxonberg/content-"):] for d in pj.get("dependencies", {})
                                   if d.startswith("@saxonberg/content-")}
            m = re.match(r"packages/content/[^/]+/content/(?:.*/)?kinds/(?:[^/]+/)*([^/]+)\.yaml$", f)
            if m:
                d = yaml.load(self.read(f), Loader=LOADER)
                s = (d.get("traits") or {}).get("shipped") if isinstance(d, dict) else None
                if s and s.get("dir"):
                    self.kind_dirs.add(s["dir"])
        for f in self.files:
            m = re.match(r"packages/content/([^/]+)/content/(.+)\.yaml$", f)
            if not m or m[1] not in self.roots:
                continue
            pack, rel = m[1], m[2]
            seg = rel.split("/")
            if seg[0] == "kinds":  # a kind's own declaration, at no path anybody cites
                continue
            doc = seg[0] in self.kind_dirs or (len(seg) > 2 and seg[1] in self.kind_dirs)
            raw = yaml.load(self.read(f), Loader=LOADER)
            path = (self.roots[pack] if doc else "") + "/" + rel
            self.rows[path] = {"pack": pack, "file": f, "raw": raw if isinstance(raw, dict) else {}, "doc": doc}
        self.children = collections.defaultdict(list)
        for p, r in self.rows.items():
            if isinstance(r["raw"].get("extends"), str) and not r["doc"]:
                self.children[r["raw"]["extends"]].append(p)

    def disk(self, f):
        with open(os.path.join(self.root, f), encoding="utf-8", errors="replace") as h:
            return h.read()

    def read(self, f):
        """The file with its FIXES in."""
        text = self.disk(f)
        for g, old, new in FIXES:
            if g == f:
                if old in text:
                    text = text.replace(old, new)
                elif (f, old) not in self.stale:
                    self.stale.append((f, old))
        for k, rank in RUNGS.items():
            if rank == "genus" and f"{TREE}/{k}/" in f and "\n  clade:" not in text:
                text = text.replace("\ndata:\n", f"\ndata:\n  clade: {TREE}/{k}\n", 1)
        return text

    def cls(self, p):
        seen = 0
        while p in self.rows and seen < 20:
            c = self.rows[p]["raw"].get("class")
            if c:
                return c
            p, seen = self.rows[p]["raw"].get("extends"), seen + 1
        return None


def decide(tree):
    """old path -> (new path, new pack, group, by_default)"""
    out = {}
    for p, r in tree.rows.items():
        pack, leaf, raw = r["pack"], p.rsplit("/", 1)[1], r["raw"]
        if p in MERGED:
            continue
        put = lambda new, group, to=NEW, default=False: out.__setitem__(p, (new, to, group, default))

        # ── brakk and the Hold's table (ruling 6) ──
        if pack == "trade-brewing" and leaf in {"brakk", "brakk-wort", "brakk-mash"}:
            sub = p[len("/trade/brewing"):]
            put("/culture/ninefold-hold" + sub, "brakk", "cultures")
            continue
        if p == "/base-library/place-settings/hold":
            put("/culture/ninefold-hold/place-settings/hold", "setting", "cultures")
            continue

        # ── sugar: the substance and the sack its own trade fills (ruling 3) ──
        if pack == "trade-cooking" and p in {"/trade/cooking/idea/material/sugar", "/trade/cooking/thing/package/sugar-sack"}:
            put("/trade/sugar/idea/material/sugar" if leaf == "sugar" else "/trade/sugar/thing/sugar-sack", "sugar", "trade-sugar")
            continue

        # ── the crops, seed to harvest (ruling 5); default: a new crop is food ──
        if pack in {"trade-farming", "trade-sugar"} and p.startswith("/stuff/idea/species/") and pack == "trade-farming":
            put(p, "species", "species-and-names")
            continue
        if pack == "trade-farming" and leaf not in NOT_FOOD:
            m = re.match(r"/trade/farming/idea/material/(?:(vegetable|pulse|spice|kitchen-herb)/)?([^/]+)$", p)
            if m:
                fam = m[1] or ("fruit" if leaf in FRUIT else "oilseed" if leaf in OILSEED else None)
                put(f"{M}/{fam + '/' if fam else ''}{leaf}", "crop-material", default=fam is None and leaf != "coffee-bean")
            elif p.startswith("/stuff/idea/material/food/cereal/"):
                put(f"{M}/cereal/{leaf}", "crop-material")
            elif p == "/stuff/idea/material/organic/saffron":
                put(f"{M}/spice/saffron", "crop-material")
            m = re.match(r"/trade/farming/thing/(plant|seed|crop|provision|crate)/(.+)$", p)
            if m and "/kind/" not in p:
                fold = {"provision": "produce"}.get(m[1], m[1])
                put(f"{T}/{fold}/{m[2]}", {"plant": "crop-plant", "seed": "crop-seed", "crate": "crop-crate"}.get(m[1], "crop-picked"))
        if pack == "trade-sugar" and re.search(r"/(thing/(plant|crop)/cane|idea/material/cane-stalk)$", p):
            put(f"{M}/cane-stalk" if leaf == "cane-stalk" else T + p[len("/trade/sugar/thing"):],
                "crop-material" if leaf == "cane-stalk" else "crop-plant" if "/plant/" in p else "crop-picked")

        # ── recipes (rulings 3 and 7); default: a new recipe of a food trade is a good's ──
        if r["doc"] and "/recipes/" in p and pack in TECHNIQUE and leaf not in TECHNIQUE[pack]:
            sub = p.split("/recipes/", 1)[1].split("/")[:-1]
            drink = pack in {"trade-hospitality", "trade-bottling", "trade-brewing", "trade-winemaking"} and leaf != "wine-poached-fruit"
            if pack == "trade-hospitality":
                fam = "hot" if sub or leaf == "coffee" else "cocktail"
            elif drink:
                fam = "poured"
            elif pack == "trade-baking":
                fam = "baking"
            elif pack == "trade-fishing":
                fam = "butchery"
            else:
                fam = sub[0] if sub else "hearth"
            put(f"{NEW_ROOT}/recipes/{fam}/{leaf}", "recipe-drink" if drink else "recipe-food", default=leaf not in KNOWN_RECIPES)

        # ── goods ──
        c = tree.cls(p)
        if not r["doc"]:
            if pack == "trade-baking" and "/thing/" in p and c in GOOD_CLASS:
                put(f"{T}/food/{leaf}", "dish")
            if pack == "trade-cooking" and "/thing/provision/" in p and leaf not in BODY_PIECE:
                put(f"{T}/drink/{leaf}" if leaf == "roasted-coffee" else f"{T}/food/{leaf}", "drink" if leaf == "roasted-coffee" else "dish")
            if p == "/trade/fishing/thing/smoked-fish":
                put(f"{T}/food/smoked-fish", "dish")
            if pack == "trade-cooking" and "/thing/package/" in p and leaf != "sack" and p not in out:
                put(f"{T}/larder/{leaf}", "larder")
            if pack == "trade-hospitality" and leaf in {"coffee-grounds", "tea-leaves"}:
                put(f"{T}/drink/{leaf}", "drink")
            if pack == "trade-bottling" and "/thing/" in p and not raw.get("abstract") and leaf not in {"can", "mixer-bottle"} \
                    and raw.get("extends") in {"/trade/bottling/thing/can", "/trade/bottling/thing/kind/mixer-bottle"}:
                put(f"{T}/drink/{leaf}" if leaf == "can-of-cola" else f"{T}/drink/mixer-bottle/{leaf}", "drink")
            if pack == "trade-distilling" and "/thing/spirit-bottle/" in p and leaf != "empty-spirit-bottle":
                put(f"{T}/drink/spirit-bottle/{leaf}", "drink")
            if p == "/trade/fishing/thing/fish-food":  # crumbs for a pet, as the dog's loaf is
                put(f"{T}/larder/fish-food", "larder")
            if p == "/stuff/thing/vessel/urn":  # a coffee urn: it is full of coffee, which moves
                put(f"{T}/drink/urn", "drink")
            # ── substances a recipe makes (hard case 2) ──
            if pack == "trade-cooking" and "/idea/material/" in p and leaf not in TRADE_SUBSTANCE[pack] and p not in out:
                put(f"{M}/{leaf}", "drink-material" if leaf in {"coffee", "tea"} else "dish-material")
            if pack == "trade-baking" and "/idea/material/" in p and "/kind/" not in p and leaf not in TRADE_SUBSTANCE[pack]:
                put(f"{M}/{leaf}", "dish-material")
            # ── the shared packs' food ──
            if p == f"{OLD_FOOD}/dog-bread":
                put(f"{M}/dog-bread", "dish-material")
            if p in {f"{OLD_FOOD}/" + x for x in ("prune", "root-vegetable", "trail-ration", "spoiled-ration")}:
                put(f"{M}/{'vegetable/' if leaf == 'root-vegetable' else ''}{leaf}", "shared-food")
            if p in {"/stuff/thing/items/" + x for x in ("prunes", "ration-stock", "root-vegetables")}:
                put(f"{T}/larder/{leaf}", "shared-food")

    # ── a kind moves when every row that extends it moves, and only then (run to a fixed point) ──
    again = True
    while again:
        again = False
        for p, r in tree.rows.items():
            if p in out or r["raw"].get("abstract") is not True or r["pack"] not in {"trade-farming", "base-library", "trade-cooking"}:
                continue
            kids = tree.children.get(p, [])
            if not kids or any(k not in out or out[k][1] != NEW for k in kids):
                continue
            leaf = p.rsplit("/", 1)[1]
            m = re.match(r"/trade/farming/thing/(plant|seed|provision)/kind/", p)
            new = f"{T}/{'produce' if m and m[1] == 'provision' else m[1]}/kind/{leaf}" if m else f"{M}/kind/{leaf}"
            out[p] = (new, NEW, "crop-kind", False)
            again = True
    return out


KNOWN_RECIPES = set("""
apple-pie birthday-cake dog-loaf flatbread ham-sandwich hardtack honey-cake lean-loaf noodles oat-cookies pizza sponge-layer
white-pizza soft-drink pint baked-custard boiled-roots fried-eggs oat-porridge omelette black-pudding ham sausage clear-broth
creamed-mash crisp-fried-cutlet fine-roast ground-chili ground-cinnamon ground-cocoa ground-coffee ground-cumin ground-pepper
mustard-powder hearth-roast hearty-stew berry-jam cooked-rice curry-powder kimchi pickled-cucumbers sauerkraut tomato-sauce
pan-fried-roots pound-salt roasted-roots root-mash salt-boiled-roots sand-roasted-roots seared-cut simple-syrup
stewed-orchard-fruit braised-pork-shoulder chicken-curry fried-potatoes grilled-skewers lentil-stew noodle-soup onion-soup
potato-dumplings raw-fish-on-rice roast-loin salt-beef-and-hardtack shared-platter stir-fried-cabbage tomato-salad toasted-cheese
toasted-ration warmed-through smoked-fish aperol-spritz coffee cosmopolitan cuba-libre daiquiri dark-and-stormy gimlet gin-tonic
brew-coffee brew-tea cocoa roasted-coffee tea manhattan margarita martini mojito moscow-mule negroni old-fashioned paloma
screwdriver tom-collins vodka-soda whiskey-ginger whiskey-sour glass-of-red glass-of-sparkling glass-of-white wine-poached-fruit
""".split())

# ─── references ──────────────────────────────────────────────────────────────────────────────
TEXT = re.compile(r"\.(ya?ml|tsx?|m?js|json|md|msh|py|sh|snap|txt|html)$")
SKIP = re.compile(r"^(docs/plans/|docs/releases/|pnpm-lock\.yaml$)")  # records of what was, and the lock
FILE_REF = re.compile(r"(?P<pack>[a-z][a-z-]*)/content/(?P<rel>[a-z][\w./-]*[\w-])")
OWN_REF = re.compile(r"(?P<up>(?:\.\./)+)content/(?P<rel>[a-z][\w./-]*[\w-])")  # `../../content/x.yaml`, from a pack's own tests
OWN_DIR = re.compile(r"[\"'`](?:\.\./)*content(?:/[^\"'`]*)?[\"'`]")
TOKEN = re.compile(r"/[a-z][\w-]*(?:/[\w-]+)+")
BARE = re.compile(r"(?<![\w/.-])(?:trade|stuff)/[a-z][\w-]*(?:/[\w-]+)+")
PACK_DIR = re.compile(r"[\"'`](?P<pack>[a-z][a-z-]*)[\"'`]\s*,\s*[\"'`]content(?:[\"'`]|/)[^)]*")
KINDS = [("content rows", r"^packages/content/[^/]+/content/.*\.yaml$"), ("pack manifests, READMEs", r"^packages/content/[^/]+/[^/]+$"),
         ("wiki pages, scripts in content", r"^packages/content/[^/]+/content/"), ("pack tests", r"^packages/content/.*(__tests__|\.test\.|/wire/)"),
         ("pack code", r"^packages/content/[^/]+/src/"), ("gate scripts' tests and goldens", r"^packages/server/scripts/__tests__/"),
         ("gate scripts", r"^packages/server/scripts/"), ("kernel tests and goldens", r"^packages/server/.*(__tests__|\.test\.)"),
         ("kernel code", r"^packages/server/"), ("wire drives and baselines", r"^packages/wire/"), ("browser walks", r"^e2e/"),
         ("docs", r"^docs/|^[A-Z]+\.md$"), ("everything else", r"")]


def kind_of(f):
    return next(k for k, rx in KINDS if re.search(rx, f))


def rel_of(path, pack, doc, roots):
    """The file, relative to a pack's content/, that a path is shipped from."""
    root = roots[pack]
    return (path[len(root) + 1:] if doc else path[1:]) + ".yaml"


class Rewriter:
    def __init__(self, tree, moves):
        merged = {a: (b, tree.rows[b]["pack"], "merged", False) for a, b in MERGED.items() if a in tree.rows and b in tree.rows}
        moves = {**moves, **merged}
        self.tree, self.moves = tree, moves
        self.roots = dict(tree.roots, **{NEW: NEW_ROOT})
        self.by_rel = {}
        for old, (new, pack, _, _) in moves.items():
            r = tree.rows[old]
            old_rel = r["file"].split("/content/", 2)[2][:-5]
            self.by_rel[(r["pack"], old_rel)] = (pack, rel_of(new, pack, r["doc"], self.roots)[:-5])
        self.recipes = {(p, rel.rsplit("/", 1)[1]): (to[0], to[1].split("recipes/", 1)[1]) for (p, rel), to in self.by_rel.items() if rel.startswith("recipes/")}
        self.givers = {tree.rows[p]["pack"] for p in moves}
        self.old_dirs = set()
        for pack, rel in self.by_rel:
            while rel:
                self.old_dirs.add((pack, rel))
                rel = rel.rpartition("/")[0]
        self.prefixes = collections.Counter()
        for old, (new, pack, _, _) in moves.items():
            if new == old:
                continue
            d = old
            while d.count("/") > 1:
                d = d.rsplit("/", 1)[0]
                self.prefixes[d] += 1

    def rewrite(self, f, text):
        """-> (new text, rewritten, [things only a person can fix])"""
        hits, hand = [], []
        out = []
        # `${ROOT}/thing/x`, where the file itself says what ROOT is
        roots = dict(re.findall(r"""^\s*(?:export )?const ([A-Z][A-Z_]*) = ["'](/[a-z][\w/-]*)["'];""", text, re.M)) if f.endswith(".ts") else {}
        for n, line in enumerate(text.split("\n"), 1):
            spans = []
            for m in re.finditer(r"\$\{([A-Z][A-Z_]*)\}(/[\w/-]*\w)(?![\w/$-])", line) if roots else ():
                t = roots.get(m[1], "") + m[2]
                if t in self.moves and self.moves[t][0] != t:
                    spans.append((m.start(), m.end(), self.moves[t][0]))
            # `recipe('trade-cooking', 'toasted-cheese')`: a pack and a recipe's word
            for m in re.finditer(r"'(trade-[a-z]+)', '([a-z][a-z-]*)'", line) if ".test." in f else ():
                to = self.recipes.get((m[1], m[2]))
                if to:
                    spans.append((m.start(), m.end(), f"'{to[0]}', '{to[1]}'"))
            for m in FILE_REF.finditer(line):
                rel = re.sub(r"\.yaml$", "", m["rel"])
                to = self.by_rel.get((m["pack"], rel))
                if to:
                    s = m.start()
                    spans.append((s, m.start("rel") + len(rel), f"{to[0]}/content/{to[1]}"))
                else:
                    spans.append((m.start(), m.end(), None))
                    d = rel.rstrip("/")
                    if (m["pack"], d) in self.old_dirs and not re.match(r"\.[a-z]", line[m.end():]) and f.endswith((".ts", ".mjs", ".py")):
                        hand.append((n, "a file or folder of the old pack, by a built path", m.group(0)))
            own = re.match(r"packages/content/([^/]+)/src/", f)
            for m in OWN_REF.finditer(line) if own else ():
                rel = re.sub(r"\.yaml$", "", m["rel"])
                to = self.by_rel.get((own[1], rel))
                spans.append((m.start(), m.start("rel") + len(rel), f"{m['up']}../{to[0]}/content/{to[1]}" if to else None))
            if own and own[1] in self.givers and f.endswith(".test.ts") and not any("its own pack" in h[1] for h in hand) and OWN_DIR.search(line):
                hand.append((n, "a test that reads its own pack's folder, which lost rows", OWN_DIR.search(line).group(0)))
            covered = [(a, b) for a, b, _ in spans]
            for m in TOKEN.finditer(line):
                if any(a < m.end() and m.start() < b for a, b in covered):
                    continue
                t = m.group(0)
                before, after = line[:m.start()], line[m.end():]
                if t in self.moves and not after.startswith(("/", "${")):
                    if after.startswith("-") or re.match(r"\w", after):
                        continue
                    if after.startswith(".yaml") or before.endswith("content"):
                        hand.append((n, "a file read from the old pack's own folder", t))
                    elif self.moves[t][0] != t:
                        spans.append((m.start(), m.end(), self.moves[t][0]))
                elif self.prefixes.get(t, 0) and t not in self.tree.rows and re.match(r"/(\$\{|\*|\{|['\"`<]|\.\.\.|…)", after) and t.count("/") > 3:
                    hand.append((n, "a folder, glob or built path over moved rows", t + after[:14]))
            for m in BARE.finditer(line):
                t = "/" + m.group(0)
                if not any(a < m.end() and m.start() < b for a, b in covered) and (t in self.moves or (self.prefixes.get(t, 0) and t.count("/") > 3 and re.match(r"/\$\{", line[m.end():]))):
                    if t not in self.moves or self.moves[t][0] != t or self.moves[t][1] != self.tree.rows[t]["pack"]:
                        hand.append((n, "a path written with no leading slash", t))
            if f.endswith((".ts", ".mjs")):
                for m in PACK_DIR.finditer(line):
                    if m["pack"] in self.givers:
                        hand.append((n, "reads the old pack's folder", m.group(0)))
            new = line
            for a, b, to in sorted((s for s in spans if s[2] is not None), reverse=True):
                new = new[:a] + to + new[b:]
                hits.append(n)
            out.append(new)
        return "\n".join(out), len(hits), hand

    def files(self):
        return [f for f in self.tree.files if TEXT.search(f) and not SKIP.search(f) and os.path.isfile(os.path.join(self.tree.root, f))]


PACKS_LIST = re.compile(r"(packs:|function PACKS\(\)[^{]*\{\s*return|const PACKS\b[^=]*=)\s*\[(\s*)")


def declare(f, text, moves):
    """A drive that names food says it needs the pack. -> (text, needs it, could say so)"""
    if not re.search(r"\.wire\.test\.ts$", f) or f"'{NEW}'" in text or not any(t in moves and moves[t][1] == NEW or t.startswith(NEW_ROOT) for t in TOKEN.findall(text)):
        return text, False, True
    m = PACKS_LIST.search(text)
    if not m:
        return text, True, "declareFile" not in text
    return text[:m.end()] + f"'{NEW}'," + (m[2] or " ") + text[m.end():], True, True


def cited(raw, rows, acc=None):
    """Every shipped path a row's own data names (comments do not count)."""
    acc = set() if acc is None else acc
    if isinstance(raw, dict):
        for k, v in raw.items():
            cited(k, rows, acc), cited(v, rows, acc)
    elif isinstance(raw, list):
        for v in raw:
            cited(v, rows, acc)
    elif isinstance(raw, str) and raw.startswith("/") and raw in rows:
        acc.add(raw)
    return acc


def class_pack(cls, roots, srcs):
    best = None
    for pack in srcs:
        r = roots[pack]
        if cls.startswith(r + "/") and (best is None or len(r) > len(roots[best])):
            best = pack
    return best


def edges(tree, moves):
    """(from pack, to pack) -> ["row -> cited row"], after the move. Test code is not an edge."""
    one = lambda p: MERGED.get(p, p) if moves else p
    where = lambda p: moves[one(p)][1] if one(p) in moves else tree.rows[one(p)]["pack"]
    srcs = {m[1] for f in tree.files if (m := re.match(r"packages/content/([^/]+)/src/", f))}
    out = collections.defaultdict(list)
    ext = set()
    for p, r in tree.rows.items():
        if moves and p in MERGED:
            continue
        a = where(p)
        for q in cited(r["raw"], tree.rows):
            if where(q) != a:
                out[(a, where(q))].append(f"{p} -> {q}")
                if r["raw"].get("extends") == q:
                    ext.add((a, where(q)))
        c = r["raw"].get("class")
        if isinstance(c, str) and (o := class_pack(c, tree.roots, srcs)) and o != a:
            out[(a, o)].append(f"{p} is a {c}")
            ext.add((a, o))
        for w in re.findall(r"recipe:([a-z][a-z-]*)", json.dumps(r["raw"], default=str)):
            for q in tree.rows:
                if "/recipes/" in q and q.endswith("/" + w) and where(q) != a:
                    out[(a, where(q))].append(f"{p} -> {q} (by its word)")
    for f in tree.files:
        m = re.match(r"packages/content/([^/]+)/src/.*\.ts$", f)
        if (m or re.match(r"packages/server/src/mud/.*\.ts$", f)) and "__tests__" not in f and ".test." not in f:
            a = m[1] if m else "kernel"
            for n, line in enumerate(tree.read(f).split("\n"), 1):
                if re.match(r"\s*(\*|//|/\*)", line):
                    continue
                for t in TOKEN.findall(line):
                    if t in tree.rows and where(t) != a and tree.rows[t]["raw"]:
                        out[(a, where(t))].append(f"{f}:{n} -> {t}")
    return out, ext


def closure(deps, pack, seen=None):
    seen = set() if seen is None else seen
    for d in deps.get(pack, ()):
        if d not in seen:
            seen.add(d)
            closure(deps, d, seen)
    return seen


def dependencies(tree, moves):
    """What each package.json gains and loses. A line goes only when the move ended its last reason."""
    before, _ = edges(tree, {})
    after, ext = edges(tree, moves)
    deps = {k: set(v) for k, v in tree.deps.items()}
    deps[NEW] = {b for a, b in after if a == NEW} | {"platform"}
    add, drop = collections.defaultdict(set), collections.defaultdict(set)
    for pack in sorted(tree.deps):
        for b in sorted({b for a, b in after if a == pack and b in deps and b != pack}):
            # Only what the move touched. An `extends:` (or a class) wants its pack named outright; a citation is
            # content with a pack reached through another.
            rows = [(x.split(" -> ")[0].split(" is a ")[0], x.split(" -> ")[-1].split(" (")[0]) for x in after[(pack, b)]]
            wanted = any(p in moves or q in moves or q in MERGED for p, q in rows) and (b != NEW or is_venue(pack, tree))
            if (pack, b) not in ext and pack in closure(deps, b):
                continue  # it only names the row, and naming it back would make a circle (as today)
            if wanted and b not in deps[pack] and (b == NEW or (pack, b) in ext or b not in closure(deps, pack)):
                deps[pack].add(b)
                add[pack].add(b)
    code = {p: "\n".join(tree.read(f) for f in tree.files if re.match(rf"packages/content/{p}/(src|wire)/.*\.ts$", f)) for p in tree.deps}
    for pack in sorted(tree.deps):
        for b in sorted(tree.deps[pack] - {"platform"}):
            if (pack, b) not in before or (pack, b) in after or re.search(rf"content-{b}\b|[/\"']{b}[/\"']", code[pack]):
                continue
            less = {**deps, pack: deps[pack] - {b}}
            if all(y in closure(less, x) for x, y in ext if x in less and y in closure(deps, x)):
                deps = less
                drop[pack].add(b)
    rings = [p for p in deps if p in closure(deps, p)]
    return deps, add, drop, rings


def is_venue(pack, tree):
    """Who may need food: places, peoples, and the test scaffold."""
    return tree.roots.get(pack, "").startswith(("/world/", "/culture", "/corpo/", "/goods/")) or pack == NEW


def report(tree, moves, verbose):
    rw = Rewriter(tree, moves)
    counts = collections.Counter((g, tree.rows[p]["pack"], pack) for p, (_, pack, g, _) in moves.items())
    print(f"FILES TO MOVE: {len(moves)} ({sum(1 for p, m in moves.items() if m[0] != p)} change their path; the rest change only their pack)")
    for (g, a, b), n in sorted(counts.items(), key=lambda x: (list(GROUPS).index(x[0][0]), x[0])):
        print(f"  {n:4}  {g:14} {a} -> {b}")
    for p, m in sorted(moves.items()):
        if m[3]:
            print(f"  ⚠ caught by a default, read it: {p} -> {m[0]}")

    for a, b in MERGED.items():
        print(f"  merged: {a} -> {b}" if a in tree.rows else f"  merged already: {a}")
    print(f"  rungs of the plant tree to write: {', '.join(p.rsplit('/', 1)[1] for p in rung_rows(tree)) or 'none'}")
    print("\nTHE TREE UNDER", NEW_ROOT)
    for d, n in sorted(collections.Counter(m[0].rsplit("/", 1)[0] for m in moves.values() if m[1] == NEW).items()):
        print(f"  {n:4}  {d[len(NEW_ROOT) + 1:]}")

    print("\nCOLLISIONS")
    bad = 0
    news = collections.defaultdict(list)
    for p, m in moves.items():
        news[m[0]].append(p)
    for n, olds in news.items():
        if len(olds) > 1 or (n in tree.rows and n not in moves):
            bad += 1
            print("  ✗", n, "<-", olds)
        if n.rsplit("/", 1)[1] != olds[0].rsplit("/", 1)[1]:
            bad += 1
            print("  ✗ a leaf is renamed:", olds[0], "->", n)
    final = {(moves[p][0] if p in moves else p): (moves[p][1] if p in moves else r["pack"]) for p, r in tree.rows.items()}
    words = collections.defaultdict(list)
    for p in final:
        if "/recipes/" in p:
            words[p.rsplit("/", 1)[1]].append(p)
        parent = p.rsplit("/", 1)[0]
        if parent in final and not (tree.rows.get(parent) or {"raw": {}})["raw"].get("class", "").endswith("Zone") and p in news and "/species/" not in p:
            bad += 1
            print("  ✗ a row under a row:", p)
    for w, ps in words.items():
        if len(ps) > 1:
            bad += 1
            print("  ✗ one recipe word, two recipes:", w, ps)
    print(f"  {bad} found")

    print("\nFOLDERS OVER 25 (merged)")
    folders = collections.Counter(p.rsplit("/", 1)[0] for p in final)
    over = {d: n for d, n in folders.items() if n > 25}
    for d, n in over.items():
        print("  ✗", d, n)
    print(f"  {len(over)} found")

    print("\nREFERENCES TO REWRITE (whole paths, by kind of file)")
    by, fs, hand = collections.Counter(), collections.Counter(), []
    for f in rw.files():
        text = tree.read(f)
        new, n, h = rw.rewrite(f, text)
        _, need, could = declare(f, new, moves)
        if need and not could:
            h.append((1, "a drive that names food and lists its packs in a way this cannot read", "packs"))
        if n:
            by[kind_of(f)] += n
            fs[kind_of(f)] += 1
        hand += [(f, *x) for x in h]
    for k, _ in KINDS:
        if by[k]:
            print(f"  {by[k]:5} in {fs[k]:4} files  {k}")
    print(f"  {sum(by.values()):5} in {sum(fs.values()):4} files  in all")

    print("\nLEFT FOR A PERSON (not rewritten)")
    for f, n, why, t in hand:
        print(f"  {f}:{n}  {why}: {t}")
    print(f"  {len(hand)} found")

    print("\nTESTS THAT WILL NAME FOOD (a trade's own test that does belongs with the food, or on a fixture of its own)")
    foods = {p for p, m in moves.items() if m[1] == NEW}
    tests = collections.defaultdict(collections.Counter)
    for f in rw.files():
        if re.search(r"__tests__|\.test\.|^e2e/|\.spec\.|/wire/", f) and (n := sum(t in foods for t in TOKEN.findall(tree.read(f)))):
            m = re.match(r"packages/content/([^/]+)/", f)
            lane = m[1] if m else "wire drives" if f.startswith("packages/wire") else "browser walks" if f.startswith("e2e") else "kernel"
            tests[lane][f] = n
    for lane, c in sorted(tests.items()):
        print(f"  {lane}: {len(c)} files, {sum(c.values())} mentions")
        if lane.startswith("trade-"):
            for f, n in sorted(c.items()):
                print(f"      {f.split('/')[-1]} ({n})")
    decl = [f for f in tests.get("wire drives", ()) if declare(f, tree.read(f), moves)[1]]
    print(f"  {len(decl)} of the wire drives declare their packs and are given '{NEW}'")
    print("\nSINGLE EDITS WHOSE TEXT IS GONE (read them: the file changed)")
    for f, old in tree.stale:
        print(f"  {f}: {old!r}")
    print(f"  {len(tree.stale)} found")

    e, ext = edges(tree, moves)
    print(f"\nTHE NEW PACK DEPENDS ON: {', '.join(sorted(b for a, b in e if a == NEW))}")
    deps = {k: set(v) for k, v in tree.deps.items()}
    deps[NEW] = {b for a, b in e if a == NEW}
    print("\nWHO NAMES THE NEW PACK")
    wrong = 0
    for (a, b), rows in sorted(e.items()):
        if b != NEW:
            continue
        ok = is_venue(a, tree) and a != "kernel"
        wrong += 0 if ok else len(rows)
        print(f"  {'  ' if ok else '✗ '}{a}: {len(rows)}{'' if ok else '  ← the wrong way'}")
        if not ok or verbose:
            for x in rows:
                print("       ", x)
    for (a, b), rows in sorted(e.items()):
        if b == "cultures" and not is_venue(a, tree) and any(x.split(" -> ")[-1].split(" (")[0] in moves for x in rows):
            wrong += len(rows)
            print(f"  ✗ {a} names a culture's row  ← the wrong way\n        " + "\n        ".join(rows))
    print(f"  {wrong} rows or lines point the wrong way")
    _, add, drop, rings = dependencies(tree, moves)
    print("\nPACKAGE.JSON")
    for p in sorted(set(add) | set(drop)):
        print(f"  {p}:" + "".join(f" +{x}" for x in sorted(add[p])) + "".join(f" -{x}" for x in sorted(drop[p])))
    print(f"  {'✗ a circle: ' + ', '.join(rings) if rings else 'no circle'}")
    print("\nOTHER EDGES THE MOVE MAKES, against package.json")
    for (a, b), rows in sorted(e.items()):
        touched = any(r.split(" -> ")[0] in moves or r.split(" -> ")[-1].split(" (")[0] in moves for r in rows)
        if touched and NEW not in (a, b) and a in deps and b not in closure(deps, a):
            print(f"  + {a} -> {b} ({len(rows)}{', by extends or class: the install refuses without it' if (a, b) in ext else ''})")
    return rw, e, ext


def apply(tree, moves):
    run = lambda *a: subprocess.run(a, cwd=tree.root, check=True, stdout=subprocess.DEVNULL)
    if subprocess.check_output(["git", "status", "--porcelain"], cwd=tree.root, text=True).strip():
        sys.exit("the tree is not clean")
    rw = Rewriter(tree, moves)
    deps, add, drop, rings = dependencies(tree, moves)
    if rings:
        sys.exit(f"the packs would go in a circle: {rings}")
    final = {f: declare(f, rw.rewrite(f, tree.read(f))[0], moves)[0] for f in rw.files()}
    changed = {f: text for f, text in final.items() if text != tree.disk(f)}
    for f, text in changed.items():
        with open(os.path.join(tree.root, f), "w", encoding="utf-8") as h:
            h.write(text)
    for old, (new, pack, _, _) in sorted(moves.items()):
        r = tree.rows[old]
        dst = f"packages/content/{pack}/content/{rel_of(new, pack, r['doc'], rw.roots)}"
        os.makedirs(os.path.dirname(os.path.join(tree.root, dst)), exist_ok=True)
        run("git", "mv", r["file"], dst)
    gone = [tree.rows[a]["file"] for a in MERGED if a in tree.rows]
    if gone:
        run("git", "rm", "-q", "-f", "--", *gone)
    for p, text in rung_rows(tree).items():
        dst = os.path.join(tree.root, "packages/content/species-and-names/content" + p + ".yaml")
        with open(dst, "w", encoding="utf-8") as h:
            h.write(text)
    base = os.path.join(tree.root, "packages/content", NEW)
    dep = lambda names: {f"@saxonberg/content-{n}": "workspace:*" for n in sorted(names)}
    with open(base + "/pack.yaml", "w") as h:
        h.write(f"id: {NEW}\nversion: 0.1.0          # reserved; nothing reads/enforces it (non-goal: version machinery)\nroot: {NEW_ROOT}\n"
                "description: >-\n  Cuisine: food and drink, what is grown to be eaten, cooked, baked, bottled, poured and\n  served, and the recipes for it. Content only: the substances and the ways of\n"
                "  making them belong to the trades.\nrequires:\n  title:\n"
                f"    # Placeless, as a trade is: the Ministry of Trade holds it, content and documents both.\n"
                f"    - {{ extent: {NEW_ROOT}, holder: {{ organization: /compact/executive/organization/trade }} }}\n")
    with open(base + "/package.json", "w") as h:
        json.dump({"name": f"@saxonberg/content-{NEW}", "version": "0.1.0", "private": True,
                   "description": "Food and drink: the crops, the goods and the recipes.", "type": "module",
                   "dependencies": {**dep(deps[NEW]), "@saxonberg/server": "workspace:*", "@saxonberg/types": "workspace:*"}}, h, indent=2)
        h.write("\n")
    for pack in ["", *sorted(tree.deps)]:
        need, less = ({NEW}, set()) if not pack else (add[pack], drop[pack])
        if not need and not less:
            continue
        f = os.path.join(tree.root, "packages/content" if pack else "", pack, "package.json")
        pj = json.load(open(f, encoding="utf-8"))
        have = pj.setdefault("dependencies", {})
        for k in dep(less):
            have.pop(k, None)
        for k, v in dep(need).items():  # each in its place, the rest of the file as it was
            items = [x for x in have.items() if x[0] != k]
            at = next((i for i, x in enumerate(items) if x[0] > k), len(items))
            have.clear()
            have.update([*items[:at], (k, v), *items[at:]])
        with open(f, "w", encoding="utf-8") as h:
            json.dump(pj, h, indent=2, ensure_ascii=False)
            h.write("\n")
    run("git", "add", "--", *sorted({f"packages/content/{m[1]}" for m in moves.values()} | {f for f in changed if os.path.exists(os.path.join(tree.root, f))} | {"package.json"} | {f"packages/content/{p}/package.json" for p in [*add, *drop]}))  # a moved file's edits too
    print(f"applied: {len(moves)} files moved, {len(changed)} files rewritten. Next: pnpm install, then the list document's steps.")


def dangling(tree, moves_file):
    """After an apply: every old path still written down, and every citation in a row that names no row."""
    olds = {}
    with open(moves_file, encoding="utf-8") as h:
        for line in h:
            if not line.startswith("#"):
                a, b = line.split("\t")[:2]
                if a != b:
                    olds[a] = b
    n = 0
    for f in tree.files:
        if not TEXT.search(f) or SKIP.search(f) or not os.path.isfile(os.path.join(tree.root, f)):
            continue
        for i, line in enumerate(tree.read(f).split("\n"), 1):
            for t in TOKEN.findall(line):
                if t in olds:
                    n += 1
                    print(f"  {f}:{i}  {t}")
    print(f"{n} mentions of an old path left")
    k = 0
    for p, r in tree.rows.items():
        e = r["raw"].get("extends")
        if isinstance(e, str) and e not in tree.rows:
            k += 1
            print(f"  {p} extends {e}, which nobody ships")
        def walk(v):
            nonlocal k
            if isinstance(v, dict):
                [walk(x) for x in v.values()]
            elif isinstance(v, list):
                [walk(x) for x in v]
            elif isinstance(v, str) and re.match(r"/(goods/cuisine|culture/ninefold-hold|stuff/idea/material)/[\w/-]+$", v) and v not in tree.rows:
                k += 1
                print(f"  {p} cites {v}, which nobody ships")
        walk({x: y for x, y in r["raw"].items() if x != "extends"})
    print(f"{k} citations that name no row")


def census(tree):
    moves = decide(tree)
    e, _ = edges(tree, moves)
    bad = [(a, x) for (a, b), rows in e.items() if b == NEW and not is_venue(a, tree) for x in rows]
    print(f"GATE 1, a trade never depends on the food pack: {len(bad)}")
    for a, x in sorted(bad):
        print(f"  {a}: {x}")
    names = collections.defaultdict(list)
    for p, r in tree.rows.items():
        d = r["raw"].get("data") or {}
        if p not in MERGED and "/idea/material/" in p and not r["doc"] and r["raw"].get("abstract") is not True and isinstance(d, dict) and d.get("name"):
            names[str(d["name"]).replace("-", " ").lower()].append((r["pack"], p))
    two = {n: v for n, v in names.items() if len(v) > 1}
    cross = {n: v for n, v in two.items() if len({a for a, _ in v}) > 1}
    print(f"\nGATE 2, a substance is defined once: {len(cross)} names shared across packs, {len(two) - len(cross)} more inside one pack")
    for n, v in sorted(two.items(), key=lambda x: (x[0] not in cross, x[0])):
        print(f"  {'' if n in cross else '(one pack) '}{n}: " + ", ".join(p for _, p in v))


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--root", default=os.path.abspath(os.path.join(HERE, "..")))
    a.add_argument("--dry-run", action="store_true", help="the default")
    a.add_argument("--apply", action="store_true")
    a.add_argument("--census", action="store_true")
    a.add_argument("--dangling", action="store_true", help="after an apply, against mapping.tsv")
    a.add_argument("--verbose", action="store_true")
    o = a.parse_args()
    tree = Tree(o.root)
    mapping = os.path.join(tempfile.gettempdir(), "pack-move-mapping.tsv")
    if o.dangling:
        return dangling(tree, mapping)
    if o.census:
        return census(tree)
    if NEW in tree.roots:
        print(f"{NEW} already exists in {o.root}: the move has been applied here, and nothing was changed")
        return
    moves = decide(tree)
    with open(mapping, "w", encoding="utf-8") as h:
        h.write("# old path\tnew path\tfrom pack\tto pack\tgroup — written by pack-move.py; change the rules, not this\n")
        for p, (new, pack, g, _) in sorted(moves.items()):
            h.write(f"{p}\t{new}\t{tree.rows[p]['pack']}\t{pack}\t{g}\n")
        for a, b in sorted(MERGED.items()):
            if a in tree.rows:
                h.write(f"{a}\t{b}\t{tree.rows[a]['pack']}\t{tree.rows[b]['pack']}\tmerged\n")
    if o.apply:
        return apply(tree, moves)
    report(tree, moves, o.verbose)


main()
