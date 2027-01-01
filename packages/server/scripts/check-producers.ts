/**
 * check-producers — ⭐⭐ **everything a recipe asks for can be made from the
 * ground**.
 *
 * ## The failure this exists for, which shipped
 *
 * `steep-barley` asked for its barley as a poured liquid, and barley is a sack
 * you carry. So no barley was ever malted by anybody, and every beer and every
 * whiskey behind it came off a shop shelf. `simple-syrup` named no substance,
 * so what it made was a blend nothing draws from, and every daiquiri used the
 * shop's bottle. Both rows were well formed, both had tests, and
 * `lint:reachability` passed both: a counter's stock line is a faucet there.
 *
 * ⚠⚠ **A shelf is not a producer.** `stockLines`, `goodPath`, `props:` and
 * `stocks:` are not read by arms A and S at all, so there is nothing to exempt
 * and no opt-out key. A slot nothing makes is closed by making it, or the
 * recipe is cut.
 *
 * ## How it decides
 *
 * A slot asks for a material TAG in a SHAPE — `bulk` (poured) or `item`
 * (carried). The gate computes what the world can make, from nothing upward:
 * what the ground, a plant, an animal or a water gives ({@link World.roots}),
 * then every process whose own inputs are already in hand, until nothing new
 * appears. ⭐ Starting from nothing is what makes a cycle fail by itself: two
 * recipes that only feed each other never start.
 *
 *  - **A** — a slot whose tag nothing makes, in either shape; a recipe's
 *    `medium` none of its slots can hold; and a recipe that goes by the word a
 *    slot asks for and pours a nameless blend instead (`simple-syrup`, whose
 *    keyword is `syrup`): it looks like the maker and nothing can use it;
 *  - **S** — the tag is made, but only in the other shape;
 *  - **T** — a recipe that makes food takes a material that is not food
 *    because it carries the tag (saltpeter as *salt*, a card of silkworm eggs
 *    as *egg*). Counted per material, whether or not a real food fits too. The recipe's own medium is exempt: sand carries
 *    the heat and is shaken off;
 *  - **N** — a food material lists `nutrients` and gives no amount for one, so
 *    eating it is a guess: the body takes it for a plain food's worth;
 *  - **C** — a seed nobody sells and no plant standing in the world drops, so
 *    the crop can never be sown: a plant that is only ever grown from its own
 *    seed gives nobody the first one. ⚠ Here a counter does count: a seed
 *    merchant is where a first seed comes from.
 *
 * ⭐ Every arm is at zero and any finding fails: no ceiling, no list of known
 * gaps, no opt-out key. It landed as a census (80 findings, after the first two were fixed), and the food build
 * closed them by growing, killing, brewing or cutting what was asked for
 * (docs/lint-family.md, census then ratchet).
 *
 * ⚠ **What it cannot see.** An act whose charge and yield are both TypeScript
 * (a spindle, a loom) is invisible unless {@link CODE_ACTS} names it; a slot it
 * should fill then reads as made by nothing. And the gate reads whether a thing
 * CAN be made, never whether anybody does — that is the soak's question.
 */

import { existsSync, readFileSync, readdirSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import {
  CONTENT,
  composesMixin,
  effectiveRows,
  inheritanceIndex,
  packSources,
  shippedDocumentFiles,
} from "./pack-roots";

const GATE = "lint:producers";

/**
 * A category that names a recipe (`recipe:tomato-sauce`): what it makes is a
 * matter of its own here, under that name, made when the recipe can be.
 */
const MADE_BY = "recipe:";

export type Shape = "bulk" | "item";
export type Arm = "A" | "S" | "T" | "N" | "C";

/** A material as this gate reads it. */
export interface MaterialFacts {
  tags: readonly string[];
  /** Whether it is something a body can eat or drink. */
  food: boolean;
  nutrients: readonly string[];
  nutrientAmounts: Readonly<Record<string, number>>;
}

/** What a process asks for: a tag, or one named material, in a shape (`any` = either). */
export interface Need {
  tag?: string;
  /** Any one of these will do (a slot's `oneOf`). */
  anyOf?: readonly string[];
  material?: string;
  shape: Shape | "any";
}

/** One way matter is made. No needs = the ground, a plant, an animal, a water, a hand. */
export interface Process {
  by: string;
  needs: readonly Need[];
  /** What it makes; `material: null` = whatever filled `needs[0]`. */
  makes: readonly { material: string | null; shape: Shape }[];
}

export interface RecipeSlot {
  slot: string;
  tag: string;
  shape: Shape;
}

export interface RecipeFacts {
  id: string;
  slots: readonly RecipeSlot[];
  /** What it is worked through, stage by stage; none for a dry working. */
  media: readonly string[];
  /** Whether what it makes is eaten or drunk. */
  makesFood: boolean;
  /** The words it goes by, when what it pours is a blend with no substance named; else none. */
  blendWords: readonly string[];
}

export interface World {
  materials: ReadonlyMap<string, MaterialFacts>;
  processes: readonly Process[];
  recipes: readonly RecipeFacts[];
  /** Every seed row, and whether somebody sells it or a standing plant drops it. */
  seeds: readonly { path: string; had: boolean }[];
}

export interface Finding {
  arm: Arm;
  recipe: string;
  slot: string;
  tag: string;
  shape: string;
  why: string;
}

/** `path|shape` for everything the world can make, worked up from nothing. */
export function producible(world: World): Set<string> {
  const have = new Set<string>();
  const met = (n: Need): string[] =>
    (n.shape === "any" ? (["bulk", "item"] as const) : [n.shape]).flatMap((shape) =>
      n.material !== undefined
        ? have.has(`${n.material}|${shape}`)
          ? [n.material]
          : []
        : wanted(n).flatMap((tag) => withTag(world, have, tag, shape)),
    );
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of world.processes) {
      const filled = p.needs.map(met);
      if (filled.some((f) => f.length === 0)) continue;
      for (const m of p.makes) {
        for (const material of m.material === null ? filled[0] ?? [] : [m.material]) {
          const key = `${material}|${m.shape}`;
          if (!have.has(key)) {
            have.add(key);
            grew = true;
          }
        }
      }
    }
  }
  return have;
}

/** The tags any one of which fills a need. */
function wanted(n: Need): readonly string[] {
  return n.anyOf ?? [n.tag ?? ""];
}

function withTag(world: World, have: ReadonlySet<string>, tag: string, shape: Shape): string[] {
  const out: string[] = [];
  for (const [path, m] of world.materials) {
    if (m.tags.includes(tag) && have.has(`${path}|${shape}`)) out.push(path);
  }
  return out;
}

/** Why nothing makes a tag in a shape: the processes that would, and what each still wants. */
function whyNot(world: World, have: ReadonlySet<string>, tag: string, shape: Shape): string {
  const carriers = [...world.materials].filter(([, m]) => m.tags.includes(tag)).map(([p]) => p);
  if (carriers.length === 0) return `no material carries '${tag}'`;
  const stuck: string[] = [];
  for (const p of world.processes) {
    if (!p.makes.some((m) => m.shape === shape && m.material !== null && carriers.includes(m.material))) continue;
    const want = p.needs.filter((n) =>
      (n.shape === "any" ? (["bulk", "item"] as const) : [n.shape]).every((s) =>
        n.material !== undefined ? !have.has(`${n.material}|${s}`) : wanted(n).every((t) => withTag(world, have, t, s).length === 0),
      ),
    );
    stuck.push(`${p.by} wants ${want.map((n) => `${n.material !== undefined ? leaf(n.material) : wanted(n).join(" or ")} (${n.shape})`).join(", ")}`);
  }
  return stuck.length > 0
    ? `made only by a process that cannot start: ${[...new Set(stuck)].join("; ")}`
    : `nothing makes ${carriers.map(leaf).join(", ")}`;
}

function leaf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The census over an already-read world — pure, so a test hands it fixtures. */
export function checkProducers(world: World): Finding[] {
  const have = producible(world);
  const out: Finding[] = [];
  const asked = new Set(world.recipes.flatMap((r) => r.slots.filter((s) => s.shape === "bulk").map((s) => s.tag)));
  for (const r of world.recipes) {
    for (const word of r.blendWords) {
      // A glass of white takes wine and is called wine: it serves, it does not make.
      const serves = [...world.materials.values()].some((m) => m.tags.includes(word) && r.slots.some((s) => m.tags.includes(s.tag)));
      if (!asked.has(word) || serves) continue;
      out.push({ arm: "A", recipe: r.id, slot: "(output)", tag: word, shape: "bulk", why: `goes by '${word}', which recipes ask for, and names no \`outputMaterial\`, so what it makes is never drawn from` });
    }
    for (const s of r.slots) {
      const at = { recipe: r.id, slot: s.slot, tag: s.tag, shape: s.shape };
      const made = withTag(world, have, s.tag, s.shape);
      const other: Shape = s.shape === "bulk" ? "item" : "bulk";
      if (made.length === 0) {
        const wrong = withTag(world, have, s.tag, other);
        if (wrong.length > 0) {
          out.push({ arm: "S", ...at, why: `made only as ${other}: ${wrong.map(leaf).join(", ")}` });
        } else {
          out.push({ arm: "A", ...at, why: whyNot(world, have, s.tag, s.shape) });
        }
      }
      if (r.makesFood && !r.media.includes(s.tag)) {
        for (const m of made) {
          if (!world.materials.get(m)!.food) {
            out.push({ arm: "T", ...at, why: `${m} carries the tag and is not food` });
          }
        }
      }
    }
    for (const medium of r.media) {
      if (r.slots.some((s) => holdsMedium(world, s, medium))) continue;
      out.push({
        arm: "A",
        recipe: r.id,
        slot: "(medium)",
        tag: medium,
        shape: "any",
        why: `worked through '${medium}' and no slot takes any, so it can never be cooked`,
      });
    }
  }
  for (const [path, m] of world.materials) {
    if (!m.food) continue;
    const missing = m.nutrients.filter((n) => !(m.nutrientAmounts[n]! >= 0));
    if (missing.length > 0) {
      out.push({ arm: "N", recipe: path, slot: "nutrients", tag: missing.join(", "), shape: "-", why: "listed with no amount" });
    }
  }
  for (const s of world.seeds) {
    if (!s.had) {
      out.push({ arm: "C", recipe: s.path, slot: "seed", tag: "-", shape: "-", why: "nobody sells it and no plant standing in the world drops it" });
    }
  }
  return out;
}

function holdsMedium(world: World, s: RecipeSlot, medium: string): boolean {
  if (s.tag === medium) return true;
  // A broth boils as the water it was made with.
  if (s.tag.startsWith(MADE_BY)) {
    return world.recipes.find((r) => MADE_BY + r.id === s.tag)?.media.includes(medium) ?? false;
  }
  return [...world.materials.values()].some((m) => m.tags.includes(s.tag) && m.tags.includes(medium));
}

// ── Reading the shipped world ──────────────────────────────────────────

/**
 * ⭐ Fields that mint a row out of living or standing nature, with no charge.
 * Copied from `check-reachability.ts`'s `FAUCETS`, minus every shelf field.
 */
const ROOT_ROWS = new Set([
  "harvestTemplatePath", // what a plant yields
  "barkPath", // a felled standard's bark
  "yieldRow", // a tap on a living body
  "cut", // a body module's carcass map
  "oreRow", // a working's ore
  "wins", // what winning a band mints
  "seedTemplatePath", // what a plant drops at harvest
]);

/** …and those that name the material itself, by the shape it comes in. */
const ROOT_MATERIALS: Readonly<Record<string, Shape>> = {
  wins: "bulk", // a bulk band fills a vessel (`OpenWorking.fillBulk`)
  yieldRow: "bulk", // sap, milk, latex: a tap that fills a pail
  fluid: "bulk", // what a bore reaches
  woodMaterialPath: "item",
  standardMaterialPath: "item",
  brashMaterialPath: "item",
};

/** Fields on a thing that turn what it is made of into something else. */
const THING_TURNS: Readonly<Record<string, Shape>> = {
  steepsInto: "bulk", // a crop put in water
  leachesTo: "bulk", // ash under the hopper
  drainsTo: "bulk", // a loaf on its drip
  charMaterialPath: "item", // a log in a clamp
};

/** Fields on a machine that name what it turns a pour into, and the tag its class takes. */
const MACHINE_TURNS: Readonly<Record<string, string>> = {
  churnsTo: "cream", // `Churn`
};

/** Fields on a material that turn it into another, wherever they nest in it. */
const MATERIAL_TURNS: Readonly<Record<string, Shape | "same">> = {
  filteredTo: "bulk",
  purifiedByBoiling: "bulk",
  residue: "bulk", // a crystallizing liquor's mother liquor
  drains: "bulk", // curd on a cloth
  product: "item", // the crystals
  productAs: "item", // …and what a mold makes of them
  elseBecomes: "bulk",
  becomes: "same", // a boil, a chill, a firing, a cure
  reducing: "item",
  scorched: "item",
  over: "item",
};

/**
 * ⚠ Acts whose charge AND yield are written in TypeScript, so no row field
 * says them. Each names the module that does it (or the row it reads the material
 * off), and {@link readWorld} throws when that no longer names the material: a line here is a process the
 * gate can check, with what it consumes, never a way to excuse a slot.
 */
const CODE_ACTS: readonly { by: string; source: string; needs: readonly Need[]; makes: readonly string[]; shape: Shape }[] = [
  {
    by: "the tanpit",
    source: "trade-tanning/source/lib/Tanning.ts",
    needs: [{ tag: "rawhide", shape: "item" }],
    makes: ["/stuff/idea/material/organic/leather"],
    shape: "item",
  },
  {
    by: "the first cut of a carcass",
    source: "species/elsewhere/stuff/content/idea/species/kind/animal.yaml",
    needs: [],
    makes: ["/stuff/idea/material/food/meat/blood"],
    shape: "bulk",
  },
  {
    by: "the smelting furnace",
    source: "trade-smelting/source/thing/SmeltingFurnace.ts",
    needs: [{ tag: "ore", shape: "item" }, { tag: "fuel", shape: "item" }],
    makes: [
      "/stuff/idea/material/alloy/bloom-iron",
      "/stuff/idea/material/alloy/cast-iron",
      "/stuff/idea/material/alloy/steel",
      "/stuff/idea/material/element/iron",
    ],
    shape: "item",
  },
  {
    by: "the charcoal clamp",
    source: "trade-fuel/source/thing/CharcoalPit.ts",
    needs: [{ tag: "wood", shape: "item" }],
    makes: ["/stuff/idea/material/organic/charcoal"],
    shape: "item",
  },
];

type Data = Record<string, unknown>;

/** Every `(key, value)` string pair anywhere in a value, with its enclosing map. */
function strings(value: unknown, key = "", owner: Data = {}, out: { key: string; value: string; owner: Data }[] = []) {
  if (typeof value === "string") out.push({ key, value, owner });
  else if (Array.isArray(value)) for (const v of value) strings(v, key, owner, out);
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) strings(v, k.startsWith("/") ? key : k, value as Data, out);
  }
  return out;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function readWorld(contentDir: string = CONTENT): World {
  const idx = inheritanceIndex(undefined, contentDir);
  const rows = new Map(effectiveRows(idx).map((r) => [r.path, r]));
  const sources = packSources(contentDir);
  const cache = new Map<string, boolean>();
  const is = (cls: string | null, mixin: string): boolean => cls !== null && composesMixin(cls, mixin, sources, cache);

  const materials = new Map<string, MaterialFacts>();
  for (const [path, r] of rows) {
    if (!path.includes("/idea/material/")) continue;
    materials.set(path, {
      tags: list(r.data.tags),
      food: is(r.class, "EdibilityMixin"),
      nutrients: list(r.data.nutrients),
      nutrientAmounts: (r.data.nutrientAmounts ?? {}) as Record<string, number>,
    });
  }

  /** What cloning a thing row puts in the world: what it holds, or what it is made of. */
  const minted = (path: string): { material: string; shape: Shape }[] => {
    const r = rows.get(path);
    if (!r) return [];
    if (is(r.class, "BulkableMixin")) {
      const held = text(r.data.interiorMaterial);
      if (held) return [{ material: held, shape: "bulk" }];
    }
    const made = text(r.data._materialPath);
    return made && !is(r.class, "BulkableMixin") ? [{ material: made, shape: "item" }] : [];
  };

  const processes: Process[] = [];
  const root = (by: string, makes: Process["makes"]): void => {
    if (makes.length > 0) processes.push({ by, needs: [], makes });
  };

  const readRoots = (where: string, data: unknown): void => {
    for (const s of strings(data)) {
      if (ROOT_ROWS.has(s.key) && rows.has(s.value) && !materials.has(s.value)) root(where, minted(s.value));
      const shape = ROOT_MATERIALS[s.key];
      if (shape && materials.has(s.value)) root(where, [{ material: s.value, shape }]);
    }
  };

  for (const [path, r] of rows) {
    readRoots(path, r.data);
    if (materials.has(path)) {
      for (const s of strings(r.data)) {
        const shape = "drains" in s.owner && s.key === "becomes" ? "item" : MATERIAL_TURNS[s.key];
        if (shape !== undefined && materials.has(s.value)) {
          for (const from of shape === "same" ? (["bulk", "item"] as const) : ["any" as const]) {
            processes.push({
              by: `${leaf(path)}'s ${s.key}`,
              needs: [{ material: path, shape: from }],
              makes: [{ material: s.value, shape: shape === "same" ? (from as Shape) : shape }],
            });
          }
        }
        // A pool that sets drops this row beside the vessel it set in.
        if (s.key === "castTemplate" && rows.has(s.value)) {
          processes.push({ by: `${leaf(path)} setting`, needs: [{ material: path, shape: "bulk" }], makes: minted(s.value).length > 0 ? minted(s.value) : [{ material: path, shape: "item" }] });
        }
      }
      // An ore gives up the metals it is made of, in a furnace with fuel.
      if (list(r.data.tags).includes("ore")) {
        for (const s of strings(r.data)) {
          if (s.key !== "materialPath" || !list(rows.get(s.value)?.data.tags).includes("metal")) continue;
          processes.push({
            by: `smelting ${leaf(path)}`,
            needs: [{ material: path, shape: "item" }, { tag: "fuel", shape: "item" }],
            makes: [{ material: s.value, shape: "item" }],
          });
        }
      }
      continue;
    }
    const own = text(r.data._materialPath);
    for (const [field, shape] of Object.entries(THING_TURNS)) {
      const to = text(r.data[field]);
      if (own && materials.has(to)) {
        processes.push({ by: `${leaf(path)}'s ${field}`, needs: [{ material: own, shape: "item" }], makes: [{ material: to, shape }] });
      }
    }
    for (const [field, tag] of Object.entries(MACHINE_TURNS)) {
      const to = text(r.data[field]);
      if (materials.has(to)) {
        processes.push({ by: leaf(path), needs: [{ tag, shape: "bulk" }], makes: [{ material: to, shape: "bulk" }] });
      }
    }
    // A mixing tub that turns out a solid: its row names the product, its class the charge.
    if (text(r.data.productTemplate)) root(path, minted(text(r.data.productTemplate)));
    // A standing water: a well, a basin, a tap over its main.
    if (is(r.class, "WaterFixtureMixin") || /\/(WaterFixture|Well|Basin)$/.test(r.class ?? "")) {
      const water = text(r.data.interiorMaterial);
      if (materials.has(water)) root(path, [{ material: water, shape: "bulk" }]);
    }
    for (const p of Array.isArray(r.data.products) ? (r.data.products as Data[]) : []) {
      if (!text(p.inputTag)) continue;
      processes.push({
        by: leaf(path),
        needs: [{ tag: text(p.inputTag), shape: "any" }],
        makes: [text(p.product), text(p.residue)].filter((m) => materials.has(m)).map((material) => ({ material, shape: "bulk" })),
      });
    }
  }

  for (const act of CODE_ACTS) {
    const file = join(contentDir, act.source);
    const src = existsSync(file) ? readFileSync(file, "utf8") : "";
    for (const material of act.makes) {
      if (!src.includes(material)) throw new Error(`${GATE}: ${act.by} is said to make ${material} in ${act.source}, which does not name it`);
    }
    processes.push({ by: act.by, needs: act.needs, makes: act.makes.map((material) => ({ material, shape: act.shape })) });
  }

  const recipes: RecipeFacts[] = [];
  /** Every shipped document of a kind, by its word. */
  const documents = (kind: string): { by: string; data: Data }[] =>
    readdirSync(contentDir)
      .sort()
      .map((pack) => join(contentDir, pack, "content"))
      .filter((root) => existsSync(root))
      .flatMap((root) => shippedDocumentFiles(root, kind, contentDir))
      .map((file) => ({
        by: leaf(file).replace(/\.yaml$/, ""),
        data: (YAML.parse(readFileSync(file, "utf8")) ?? {}) as Data,
      }));

  for (const { by, data } of documents("recipe")) readRecipe(data, by);
  for (const { by, data } of documents("body-module")) readRoots(by, data);
  for (const { by, data } of documents("maturation-profile")) {
    for (const key of ["productMaterial", "turnedMaterial", "leesMaterial"]) {
      const to = text(data[key]);
      if (!materials.has(to)) continue;
      // A wheel ripens as a wheel; a vat works as a vat.
      for (const shape of ["bulk", "item"] as const) {
        processes.push({ by, needs: [{ tag: text(data.inputCategory), shape }], makes: [{ material: to, shape }] });
      }
    }
  }
  // A pour that rekeys a working batch (rennet into souring milk).
  for (const { by, data } of documents("maturation-profile")) {
    for (const s of strings(data)) {
      if (s.key !== "becomes" || !materials.has(s.value) || !text(s.owner.category)) continue;
      processes.push({
        by,
        needs: [{ tag: text(data.inputCategory), shape: "bulk" }, { tag: text(s.owner.category), shape: "bulk" }],
        makes: [{ material: s.value, shape: "bulk" }],
      });
    }
  }
  for (const { by, data } of documents("fraction-schedule")) {
    for (const s of strings(data)) {
      if (/^(productMaterial|residueMaterial|material)$/.test(s.key) && materials.has(s.value)) {
        processes.push({ by, needs: [{ tag: text(data.inputCategory), shape: "bulk" }], makes: [{ material: s.value, shape: "bulk" }] });
      }
    }
  }

  function readRecipe(data: Data, id: string): void {
    const authoredSlots = Array.isArray(data.inputSlots) ? (data.inputSlots as Data[]) : [];
    const shapeOf = (s: Data): Shape => (s.kind === "item" ? "item" : "bulk");
    const asksOf = (s: Data): string[] => (Array.isArray(s.oneOf) ? list(s.oneOf) : [text(s.category)]);
    // ⭐ Everything a cook MAY put in it has to be makeable, the choices too; but
    // the dish itself waits only on what it cannot be made without.
    const slots: RecipeSlot[] = authoredSlots.flatMap((s) =>
      asksOf(s).map((tag) => ({ slot: text(s.slot), tag, shape: shapeOf(s) })),
    );
    const needed: Need[] = authoredSlots
      .filter((s) => s.optional !== true && s.upTo === undefined)
      .map((s) => ({ anyOf: asksOf(s), shape: shapeOf(s) }));
    const media = [data, ...(Array.isArray(data.stages) ? (data.stages as Data[]) : [])]
      .map((s) => text(s.medium))
      .filter((m) => m !== "");
    const asked = [...slots];
    const finish: Need[] = [];
    const garnish = data.garnish as Data | undefined;
    if (garnish) {
      asked.push({ slot: "(garnish)", tag: text(garnish.category), shape: "item" });
      finish.push({ tag: text(garnish.category), shape: "item" });
    }
    // A drink over ice draws it loose, from a bin or a bag.
    if (/^(cubes|crushed)$/.test(text(data.ice))) {
      asked.push({ slot: "(ice)", tag: "ice", shape: "bulk" });
      finish.push({ tag: "ice", shape: "bulk" });
    }
    const authored = text(data.outputMaterial);
    const application = text(data.outputApplication) || "bulk";
    const makes: { material: string | null; shape: Shape }[] = [];
    if (application === "tangible") {
      // ⚠ With no `outputMaterial` the thing is made of what went in, whatever
      // its row says (`applyTangibleOutput`): the first item, else the pour.
      makes.push({ material: authored || null, shape: "item" });
    } else if (application === "bulk" && authored) {
      makes.push({ material: authored, shape: "bulk" });
    }
    makes.push({ material: MADE_BY + id, shape: application === "tangible" ? "item" : "bulk" });
    const first = needed.find((s) => s.shape === "item") ?? needed[0];
    const needs = [...(first ? [first] : []), ...[...needed, ...finish].filter((s) => s !== first)];
    processes.push({ by: id, needs, makes });
    for (const v of Array.isArray(data.volatiles) ? (data.volatiles as Data[]) : []) {
      processes.push({ by: id, needs, makes: [{ material: text(v.material), shape: "bulk" }] });
    }
    const residue = text((data.outputResidue as Data | undefined)?.template);
    if (residue) processes.push({ by: id, needs, makes: minted(residue) });

    const out = rows.get(text(data.outputTemplate));
    const outMaterial = authored || (application === "tangible" ? text(out?.data._materialPath) : "");
    const makesFood =
      application === "edible" ||
      (outMaterial ? materials.get(outMaterial)?.food === true : application === "bulk");
    materials.set(MADE_BY + id, { tags: [MADE_BY + id], food: makesFood, nutrients: [], nutrientAmounts: {} });
    recipes.push({
      id,
      slots: asked,
      media,
      blendWords: application === "bulk" && !authored ? [...new Set([id, ...list(data.keywords)])] : [],
      makesFood,
    });
  }

  const had = seedsHad([...rows.values()]);
  const seeds = [...rows.values()]
    .filter((r) => r.path.includes("/thing/") && /\/Seed$/.test(r.class ?? ""))
    .map((r) => ({ path: r.path, had: had.has(r.path) }));

  return { materials, processes, recipes, seeds };
}

/**
 * Arm C: what a stock line sells or a place puts out, and what a plant that
 * stands somewhere drops. A plant stands where any row but its own seed's names
 * it, and one that only its seed grows into waits on the seed.
 */
export function seedsHad(rows: readonly { path: string; data: Data }[]): Set<string> {
  const had = new Set<string>();
  const drops = new Map<string, string>();
  const named = new Set<string>();
  for (const r of rows) {
    for (const s of strings(r.data)) {
      if (s.key === "seedTemplatePath") drops.set(r.path, s.value);
      else if (/^(itemTemplatePath|seedPath)$/.test(s.key)) had.add(s.value);
      if (s.key !== "growsIntoPath" && s.value !== r.path) named.add(s.value);
    }
  }
  for (const [plant, seed] of drops) if (named.has(plant)) had.add(seed);
  return had;
}

const LABELS: Record<Arm, string> = {
  A: "slots nothing makes",
  S: "slots made only in the other shape",
  T: "food slots a non-food fills",
  N: "foods with a nutrient and no amount",
  C: "seeds nobody sells and no standing plant drops",
};

function main(): void {
  const world = readWorld();
  const findings = checkProducers(world);
  const show = (f: Finding): string => `${f.recipe} · ${f.slot} · ${f.tag} (${f.shape}) — ${f.why}`;
  for (const arm of Object.keys(LABELS) as Arm[]) {
    const mine = findings.filter((f) => f.arm === arm);
    if (mine.length === 0) {
      console.log(`${GATE}: arm ${arm}, ${LABELS[arm]}: none ✔`);
      continue;
    }
    console.error(`${GATE}: ✗ arm ${arm}, ${LABELS[arm]}: ${mine.length}`);
    for (const f of mine) console.error(`  ✗ ${show(f)}`);
    process.exitCode = 1;
  }
  if (findings.length > 0) {
    console.error(
      "\nMake it: a recipe, a plant, a tap, a cut or a working that gives the tag in that shape. " +
        "A counter's stock line is not a source, and there is no exemption to add.",
    );
  }
}

if (process.argv[1] && process.argv[1].endsWith("check-producers.ts")) {
  main();
}
