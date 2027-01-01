/**
 * check-light-sources — ⭐⭐ **where does the light in this room come from,
 * and can the list of rooms that cannot answer only get shorter?**
 *
 * ## Why
 *
 * Before the envelope build, a room's light was a number somebody typed.
 * 195 Location rows shipped; 84 authored an `ambientIntensity` and 111 did
 * not, and neither group had a reason — the university-avenue crossing,
 * the market square, the terminal hall and the general store's shop floor
 * authored nothing and were therefore **pitch black at noon**, while a
 * dormitory authored 30 lumens that meant *"lit by day"* and burned
 * through the night.
 *
 * The build's rule (requirements S2) is: **every room's light has a named
 * source.** Three sources and nothing else — the sky, something lit in the
 * room, and spill through an open boundary. A room with none of the three
 * is dark, and that is correct rather than a bug.
 *
 * ⭐ The common case is **derived and needs no row**: a scope the biome
 * chain says is open to the sky follows the sun, and one that is not has
 * no ambient at all. So this gate is not a census of light — it is a
 * census of **exceptions**, and every exception is a line somebody had to
 * write in this file.
 *
 * ## The four lists
 *
 * {@link UNDECLARED_INTERIOR_AMBIENT} is the DEBT and the only list with a
 * falling ceiling: rooms that are not open to the sky, emit ambient light
 * anyway, and say nothing about where it comes from. Each one is either a
 * `glow`, a `sky` through an opening, or a value that meant *lit by day*
 * and should be deleted in favor of a lamp, a hearth, or spill.
 *
 * The other three are the sanctioned exceptions, each with a ceiling equal
 * to its own length so that adding one is a diff a reviewer reads:
 * {@link SKYLIT_INTERIORS} (an enclosed room a window or skylight reaches),
 * {@link INHERENT_GLOWS} (a luminous cave, a holodeck floor),
 * {@link DARK_UNDER_THE_SKY} (a sky-exposed place that is nonetheless
 * dark — a deep well, the bottom of a shaft).
 *
 * ## The clauses
 *
 *   (a) ⭐ every non-sky-exposed row with `ambientIntensity > 0` and no
 *       `ambientSource` is in {@link UNDECLARED_INTERIOR_AMBIENT}, whose
 *       length may fall and may never rise; a listed row that has since
 *       declared a source (or dropped the value) is STALE and fails, so
 *       paying the debt is what deletes the line.
 *   (b) an `ambientSource: sky` on an ENCLOSED row names an
 *       `ambientOpening`, that detail id exists in the row's own
 *       `details:`, and the row is listed in {@link SKYLIT_INTERIORS}.
 *       ⭐ The opening is what makes *"daylight reaches this room"* a
 *       claim a player can walk up to and look at, rather than a number.
 *   (c) every `glow` row is in {@link INHERENT_GLOWS} and every `none` row
 *       is in {@link DARK_UNDER_THE_SKY}, both at their ceilings, both
 *       failing on a stale entry.
 *   (d) a row authoring an `ambientIntensity` calibration that reads below
 *       `lit` at its own size scale is **WARNED, never failed**. An author
 *       may deliberately want a gloomy room, and
 *       `check-descriptor-banks.ts` already wrote down why a gate that
 *       second-guesses authorial intent is worse than no gate.
 *   (j) ⭐ a row whose `ambientIntensity` calibration reads **blinding**
 *       (≥ 200 lux) at its own size scale FAILS: `look` there shows only
 *       glare. The other direction from (d), and not a matter of taste
 *       (soak lane, 2026-12-10, #248).
 *   (e) ⭐⭐ **no lamp object anywhere** (acceptance 6). A STREET declaring
 *       `lighting` (the town's service — a row whose class composes
 *       `PublicLightingMixin`) places nothing that emits light, and no class in
 *       the kernel or any pack `source/` is named `*Lamppost*` / `*StreetLamp*`
 *       / `*StreetLight*`. The town's lamps are a PROPERTY of the street
 *       and prose beside it; minting one identical fueled object per
 *       street would be 41 fuel reserves reconciling to produce a number
 *       that is the same for all of them.
 *   (f) ⚠⚠ no row authors `celestialProfile`. `CelestialApi.skyFactorNow()`
 *       is one memo for the whole realm, read synchronously by the light
 *       walk with no location in hand — a second profile would make it
 *       silently wrong for every room it does not describe. Envelope D1;
 *       `CelestialLogic.profileFor` throws at runtime, and this is the
 *       build-time half.
 *   (g) ⚠ a row whose class composes `BurnerMixin` authors `lit:`.
 *       `BurnerMixin.lit` defaults **true**, so a lantern row that
 *       forgets it ships burning, with its fuel draining, on a shelf in a
 *       shop.
 *   (h) a burner row has a fuel path and a power (see the clause).
 *   (i) ⭐ a row the SKY lights (`derived:sky` or `declared:sky`) does not
 *       state an `ambientColorTemperature` in its own data. Daylight's
 *       color is the realm's — one setting, `light.sky.colorK` — and the
 *       place answers it whatever the row typed, so a typed color would be
 *       a line the engine ignores in silence (place-rows D2/D3). Ceiling 0,
 *       no list; `--fix` deletes the lines.
 *
 * ## Usage
 *
 *   pnpm lint:light-sources            # the gate (clauses a–i)
 *   pnpm lint:light-sources --fix      # delete clause (i)'s lines
 *   pnpm lint:light-sources --report   # every Location row and its source
 *   pnpm lint:light-sources --seed     # candidates for list (a), to curate
 */

import { readFileSync, existsSync, writeFileSync } from "fs";
import { join, dirname, relative } from "path";
import { fileURLToPath } from "url";
import {
  chainInitializers,
  composesMixin,
  packSources,
  packSrcFiles,
  MUD,
  type PackSource,
  effectiveRows,
  inheritanceIndex,
  type InheritanceIndex,
} from "./pack-roots";
import { fixText } from "./check-row-repeats";

// ⚠ Template inheritance: a CHILD row states no `class:`, so selecting on
// the raw field skips it SILENTLY — which reads exactly like a pass. Every
// row this gate reads comes through `effectiveRows` (#213).
let _inheritIdx: InheritanceIndex | null = null;
function inheritIdx(): InheritanceIndex {
  return (_inheritIdx ??= inheritanceIndex());
}


const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER = join(HERE, "..");
const REPO = join(SERVER, "..", "..");

/** The lux at which a room stops being gloomy — `LIGHT_BANDS`' `lit`. */
const LIT_LUX = 20;
/**
 * The lux at which a room reads `blinding` — `LIGHT_BANDS`' top band, where
 * `look` answers only "The glare here is hard to look into." (Light.ts).
 */
const BLINDING_LUX = 200;

/**
 * ⚠⚠ **The debt.** Enclosed rooms that emit ambient light and do not say
 * where it comes from.
 *
 * Every one of these is a number somebody typed. The content pass (W6)
 * decides, one room at a time, which of three things each actually is:
 *
 *   - **It meant *lit by day*** — delete the value. If the room has a
 *     doorless exit to somewhere open to the sky, the light walk already
 *     carries daylight in at full strength, and the room is lit when it
 *     should be and dark when it should be, for free.
 *   - **It meant *there is a lamp in here*** — put a lamp or a hearth in
 *     the row's `props:`. Then it burns fuel and goes out, which is the
 *     whole point of the build.
 *   - **It meant *there is a window*** — `ambientSource: sky` plus the
 *     detail the light comes through, and a line in
 *     {@link SKYLIT_INTERIORS}.
 *
 * ⭐ To pay one down: do one of those three, delete its line here, and the
 * ceiling falls with it. Clause (a) fails if you do the first without the
 * second, which is what makes the meter honest.
 */
export const UNDECLARED_INTERIOR_AMBIENT: readonly string[] = [
  // ⭐⭐ **PAID IN FULL at W6.** The census opened at FIFTY: fifty enclosed
  // rooms emitting ambient light and saying nothing about where it came
  // from. Every one of them is now one of five things, and each is a
  // sentence somebody had to mean:
  //
  //   - **outdoors, and the realm did not know** (8 rows). Rejection's
  //     whole surface authored 8000 lumens and NO BIOME AT ALL, so it got
  //     no weather either. A `_biomePath` line each and the constant
  //     deleted.
  //   - **lit by SPILL** (19 rows) — a doorway standing open onto a yard,
  //     a street, a square. The light walk already carries daylight one
  //     hop at full strength, so these cost no authored number at all and
  //     go dark at night for free.
  //   - **lit through a named opening** (16 rows) — a window, a fanlight,
  //     roof lights, the gaps between a woodshed's boards. Listed below,
  //     each naming a detail a player can walk up to and look at.
  //   - **dark, on purpose** (5 rows) — two interior corridors, a back
  //     bedroom with no window, a cellar, a cold store. The corridor
  //     authored NINE lumens, which was a room already admitting it had
  //     no light.
  //   - **an inherent glow** (1 row) — the holodeck floor, which is
  //     itself the light.
  //
  // Plus one DEAD field deleted: the transport coach authored forty
  // lumens and is a `Vessel`, which does not compose `AmbientLit` at all.
  //
  // ⚠ The ceiling is now ZERO and it is a ratchet. A new enclosed room
  // that emits light without saying why is a build error.
];

/**
 * Today's count, and it is a RATCHET: it may fall and may never rise. The
 * ceiling IS the list's length, so the two can never disagree.
 */
export const UNDECLARED_INTERIOR_AMBIENT_CEILING =
  UNDECLARED_INTERIOR_AMBIENT.length;

/**
 * Enclosed rooms daylight genuinely reaches, through an opening the row
 * also authors as a detail you can look at.
 */
export const SKYLIT_INTERIORS: readonly string[] = [
  '/world/terminus/city/goods-yards/sugar-house/place/ground/boiling-floor', // the roof louver the copper's steam goes up through — the sugar build's live walk found the house dark at noon
  '/world/terminus/city/goods-yards/sugar-house/place/ground/curing-house', // small shuttered windows high in the end wall
  '/world/terminus/city/goods-yards/sugar-house/place/ground/store', // a barred window over the counter
  '/world/terminus/country/waponi-woo/boiling-house/place/curing-house', // slatted openings under the eaves, for the drain's air
  '/world/terminus/hills/rejection/hanging-wood/lean-to', // open along its front to the ashery clearing — daylight under the eaves
  '/world/terminus/country/hearts-delight/place/mill-house', // little windows at the top of the wheel shaft — the light the dust hangs in
  '/world/terminus/country/hearts-delight/paper-mill/place/vat-house', // the vat stands by the window: a vatman holds every sheet up to it (paper W2)
  '/world/terminus/country/hearts-delight/paper-mill/place/loft', // louvered on every side for the air, and the light comes with it (paper W2)
  '/world/terminus/city/market/bathhouse/place/vestibule', // high misted windows over the boot bench
  '/world/terminus/city/market/bathhouse/place/baths', // high misted windows over the tubs
  '/world/terminus/city/market/bathhouse/place/gym', // one high window over the barbell
  '/world/terminus/city/wharfside/lavoir/place/laundry', // a low doorway onto the open lavoir, its only light
  '/world/terminus/eternal/duncan-hall/place/lobby', // a fanlight over solid, shut front doors — the only daylight the room gets
  '/world/terminus/eternal/duncan-hall/unit/room', // a narrow window over the desk
  '/world/terminus/city/mayfield-row/seznick-house/place/main', // a sash window onto the row
  '/world/terminus/city/mayfield-row/seznick-house/place/hall', // a fanlight over the door — about an hour of it each morning
  '/world/terminus/hills/hinkley-hills/house/indoors/hall', // a tall sash window beside the door
  '/world/terminus/hills/hinkley-hills/house/indoors/kitchen', // a small window over the sink
  '/world/terminus/hills/hinkley-hills/house/indoors/scullery', // a small window over the stone sink (water-supply W4)
  '/world/terminus/city/goods-yards/brewing/place/floor', // high shuttered windows above the coppers
  '/world/terminus/city/goods-yards/vintner/place/floor', // square windows under the eaves, in thick green glass
  '/world/terminus/city/hearthworks/place/cookhouse', // a wide unglazed window over the wash bench
  '/world/terminus/city/hearthworks/place/smithy', // a shuttered opening above the bellows — a smith must see the color of the iron
  '/world/terminus/city/hearthworks/place/woodshed', // ⭐ the GAPS between the boards, which is what keeps the wood dry
  '/goods/furniture/place/room/kitchen', // a window over the work bench
  '/trade/distilling/place/warehouse', // roof lights along the ridge
  '/goods/furniture/place/room/bedroom', // a window with a catch that sticks
  '/goods/furniture/place/room/living', // a window taking up most of one wall
  '/goods/furniture/place/room/bathroom', // a small frosted window, high up
  // ⭐ Blueprint rooms that extend the three above —
  // the same window, inherited.
  '/world/terminus/hills/hinkley-hills/house/indoors/bedroom', // the generic bedroom's window
  '/world/terminus/hills/hinkley-hills/house/indoors/living', // the generic living room's window
  '/world/terminus/country/hearts-delight/farmstead/place/house', // the generic bedroom's window
  '/world/terminus/city/mayfield-row/seznick-house/place/bathroom', // the generic bathroom's frosted window
  '/world/terminus/hills/hinkley-hills/house/indoors/bathroom', // the same frosted window, and a copper
  '/world/terminus/country/hearts-delight/creamery/place/floor', // high north-facing louvered windows — light without sun on the milk
  '/world/terminus/country/hearts-delight/creamery/place/cheese-room', // an iron grating at the top of the cellar wall
  '/world/terminus/country/hearts-delight/dairy/place/byre', // the wide byre door, propped open — milking is done by daylight
  '/world/terminus/country/hearts-delight/brickfield/place/molding-shed', // its whole south side open to the yard — molding is done by daylight
  '/world/terminus/country/hearts-delight/brickfield/place/potters-shop', // the big window over the wheel, and the door
  '/world/terminus/city/goods-yards/rubber-works/place/ground/works/floor', // tall iron-framed windows down the yard wall
  '/world/terminus/city/goods-yards/rubber-works/place/ground/wing/store', // a small barred window high in the end wall
  '/world/terminus/city/goods-yards/rubber-works/place/loft/loft', // a dormer in the slope of the roof
  '/world/terminus/city/goods-yards/rubber-works/place/tower/tower', // a window in each wall
  '/world/terminus/hills/rejection/place/foundry', // a row of high dusty windows along the molding floor — a founder reads the melt's color by it
];

/**
 * Rooms with an inherent, always-on, non-sky ambient: a luminous cave, a
 * floor that is itself a light. These do NOT follow the sun.
 */
export const INHERENT_GLOWS: readonly string[] = [
  '/platform/place/sandbox/CircleFloor', // ⭐ the circle's floor IS the light. Does not follow the sun, because it is not the sun.
  '/world/lounge/place/lounge', // a dim room at any hour, just light enough to read a page by (the owner, 2026-12-29). Where everybody wakes, so never dark, and every room of it alike (`place/kind/lounge-room`).
  '/world/lounge/place/side-room', // the same light: a side room of the lounge is a lounge.
];

/**
 * ⭐ Burners that carry no fuel of their own, and are right not to —
 * clause (h) skips these.
 *
 * A `fuelSource()` of `'worked'` is a fire with no matter in it at all:
 * the power comes from the caster, not from a bed, which is why it has
 * neither a capacity nor a charge. ⚠ It is NOT exempt from the physics —
 * it still spends the room's air and still smothers in a sealed cellar,
 * which is the honest answer the Fire school inherits.
 */
export const NO_FUEL_OF_ITS_OWN: readonly string[] = [
  '/system/arcana/thing/magic/worked-flame', // ⭐ heat without fuel; the spell is the power
  '/world/lounge/thing/oven/kitchen-oven', // heat off the lounge's mana line: `ManaOven` holds no fuel
];

/**
 * Sky-exposed places that are nonetheless dark — the bottom of a shaft, a
 * deep well, a place the sky is technically above and practically not.
 */
export const DARK_UNDER_THE_SKY: readonly string[] = [];

/** Class names that would BE a street lamp. Clause (e) refuses all of them. */
const LAMP_OBJECT_PATTERNS = [/Lamppost/, /StreetLamp/, /StreetLight/];

interface Row {
  path: string;
  file: string;
  class: string;
  /** The EFFECTIVE data — the row's own keys over its `extends:` chain. */
  data: Record<string, unknown>;
  /** The row's OWN `data:` — what its file states (clause (i)). */
  own: Record<string, unknown>;
  /**
   * `abstract: true` — a KIND rows extend (a construction kind, a
   * building's premises), never a place. Clauses (a)–(d) judge places and
   * skip it; clause (i) still reads it, because a color a kind states
   * would reach every place that extends it (place-rows W2).
   */
  abstract: boolean;
}

/** Every content row every pack ships, keyed by template path — through the one reader (#213). */
function contentRows(): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of effectiveRows(inheritIdx(), { includeAbstract: true })) {
    if (r.pack === "kernel" || typeof r.class !== "string") continue;
    out.set(r.path, {
      path: r.path,
      file: relative(REPO, r.file),
      class: r.class,
      data: r.data,
      own: (r.raw.data as Record<string, unknown>) ?? {},
      abstract: r.raw.abstract === true,
    });
  }
  return out;
}

const atmosphericCache = new Map<string, boolean>();
const ambientLitCache = new Map<string, boolean>();

/** A scope whose light the place itself answers — `AmbientLitMixin`. */
function isAmbientLitRow(row: Row, sources: readonly PackSource[]): boolean {
  return composesMixin(row.class, "AmbientLitMixin", sources, ambientLitCache);
}
const skyBiomeCache = new Map<string, boolean>();
const burnerCache = new Map<string, boolean>();

/** A scope that can carry an atmosphere — a Location or a Vessel. */
function isAtmosphericRow(row: Row, sources: readonly PackSource[]): boolean {
  return composesMixin(row.class, "AtmosphericMixin", sources, atmosphericCache);
}

function isBurnerRow(row: Row, sources: readonly PackSource[]): boolean {
  return composesMixin(row.class, "BurnerMixin", sources, burnerCache);
}

/**
 * Is this biome row's class a `SkyExposedBiome`?
 *
 * ⚠ The CLASS decides, never the folder. (`indoor/cafeteria-atrium` was a
 * `SkyExposedBiome` under the `indoor/` admin folder — an atrium has a
 * glass roof — and a path test would have left it dark at noon. Since the
 * rubber build a glass roof is a place's own `roof:`, and that row is gone.)
 */
function isSkyBiome(path: string, rows: Map<string, Row>, sources: readonly PackSource[]): boolean {
  const row = rows.get(path);
  if (!row) return false;
  return composesMixin(row.class, "SkyExposedMixin", sources, skyBiomeCache);
}

/**
 * ⭐ Is this row open to the sky, as the runtime walk would decide it?
 *
 * `skyExposedWalk` reads the scope's own `_biomePath` (then its enclosing
 * containers', which a room root has none of) and asks whether that biome
 * composes `SkyExposedMixin`; no biome resolves to `false`. This mirrors
 * it exactly — which is the point: the gate must agree with the game.
 */
function isSkyExposedRow(
  row: Row,
  rows: Map<string, Row>,
  sources: readonly PackSource[],
): boolean {
  // ⭐ (rubber build) A row that says what is over it answers from that:
  // `roof: none` is open; a roof whose every layer's material authors a
  // `lightAbsorption` passes the sky (glass); any other roof is opaque.
  // Only a row with no `roof:` falls back to the legacy biome walk.
  const roof = row.data.roof;
  if (roof === "none") return true;
  if (roof !== undefined && roof !== null) {
    const layers = Array.isArray(roof) ? roof : [roof];
    return layers.every((l) => {
      const m = (l as { material?: unknown })?.material;
      return typeof m === "string" && rows.get(m)?.data.lightAbsorption !== undefined;
    });
  }
  const biome = row.data._biomePath;
  if (typeof biome !== "string") return false;
  return isSkyBiome(biome, rows, sources);
}

function ambientIntensityOf(row: Row): number {
  const v = row.data.ambientIntensity;
  return typeof v === "number" ? v : 0;
}

function ambientSourceOf(row: Row): string | null {
  const v = row.data.ambientSource;
  return typeof v === "string" ? v : null;
}

/**
 * The row's light-receiving area in m², where it is knowable statically:
 * the row's own `extent` squared, else the longest-prefix zone row's
 * `cellSize` squared. `null` when neither is authored — the warning in
 * clause (d) simply skips those rather than guessing.
 */
function sizeScaleOf(row: Row, rows: Map<string, Row>): number | null {
  const own = row.data.extent;
  if (typeof own === "number" && own > 0) return own * own;
  let best: number | null = null;
  let bestLen = -1;
  for (const [path, candidate] of rows) {
    if (!row.path.startsWith(path + "/")) continue;
    const cell = candidate.data.cellSize;
    if (typeof cell !== "number" || cell <= 0) continue;
    if (path.length > bestLen) {
      bestLen = path.length;
      best = cell * cell;
    }
  }
  return best;
}

interface Reading {
  row: Row;
  skyExposed: boolean;
  source: string | null;
  ambient: number;
}

/**
 * Every atmospheric PLACE row and how it is lit. ⭐ An abstract row is a
 * kind, not a place, and is left out unless `withKinds` (clause (i)).
 */
function readings(withKinds = false): { readings: Reading[]; rows: Map<string, Row>; sources: readonly PackSource[] } {
  const rows = contentRows();
  const sources = packSources();
  const out: Reading[] = [];
  for (const row of rows.values()) {
    if (row.abstract && !withKinds) continue;
    if (!isAtmosphericRow(row, sources)) continue;
    out.push({
      row,
      skyExposed: isSkyExposedRow(row, rows, sources),
      source: ambientSourceOf(row),
      ambient: ambientIntensityOf(row),
    });
  }
  out.sort((a, b) => a.row.path.localeCompare(b.row.path));
  return { readings: out, rows, sources };
}

function report(): void {
  const { readings: rs } = readings();
  console.log(
    `\nlint:light-sources --report — ${rs.length} atmospheric row(s).\n`,
  );
  for (const r of rs) {
    const how = r.source
      ? `declared:${r.source}`
      : r.skyExposed
        ? "derived:sky"
        : r.ambient > 0
          ? "UNDECLARED"
          : "dark (lit by what is in it, or by spill)";
    const cal = r.ambient > 0 ? ` [${r.ambient} lm authored]` : "";
    console.log(`  ${r.row.path}  — ${how}${cal}`);
  }
  console.log();
}

/**
 * ⭐ Clause (i): is this row lit by the sky AND typing its own color?
 * `skyExposed`/`source` are the reading's — the static form of the
 * runtime's `isSkyLit()`: a declared `sky`, or no declaration and open to
 * the sky. Returns the finding, or `null`.
 */
export function skyColorFinding(r: {
  row: Pick<Row, "file" | "own">;
  skyExposed: boolean;
  source: string | null;
}): string | null {
  const skyLit = r.source === "sky" || (r.source === null && r.skyExposed);
  if (!skyLit) return null;
  if (r.row.own.ambientColorTemperature === undefined) return null;
  return (
    `${r.row.file}: states \`ambientColorTemperature\`, but this row is ` +
    `lit by the sky, whose color is the realm's (\`light.sky.colorK\`) — ` +
    `the line is ignored. Delete it (pnpm -C packages/server ` +
    `lint:light-sources --fix).`
  );
}

function skyColorReadings(): Reading[] {
  const { readings: rs, sources } = readings(true);
  return rs.filter(
    (r) => isAmbientLitRow(r.row, sources) && skyColorFinding(r) !== null,
  );
}

/** `--fix`: delete every clause-(i) line, through row-repeats' `fixText`. */
function fix(): void {
  const hits = skyColorReadings();
  const flagged: string[] = [];
  for (const r of hits) {
    const abs = join(REPO, r.row.file);
    const res = fixText(readFileSync(abs, "utf8"), ["ambientColorTemperature"], false);
    writeFileSync(abs, res.text);
    for (const f of res.flagged) flagged.push(`${r.row.file}: ${f}`);
  }
  console.log(`lint:light-sources --fix: deleted ${hits.length} line(s).`);
  for (const f of flagged) console.log(`  ⚠ read: ${f}`);
}

function seed(): void {
  const { readings: rs } = readings();
  const candidates = rs.filter(
    (r) => !r.skyExposed && r.source === null && r.ambient > 0,
  );
  console.log(
    `\nlint:light-sources --seed — ${candidates.length} enclosed row(s) ` +
      `emitting ambient light with no declared source.\n` +
      `Paste into UNDECLARED_INTERIOR_AMBIENT; the ceiling is the list's ` +
      `own length.\n`,
  );
  for (const r of candidates) {
    console.log(`  '${r.row.path}', // ${r.ambient} lm`);
  }
  console.log();
}

/**
 * Clause (e)'s source half: no class anywhere IS a street lamp. Walks the
 * kernel tree AND every pack's `source/`, because a pack can ship classes.
 */
function lampObjectClasses(sources: readonly PackSource[]): string[] {
  const found: string[] = [];
  const trees = [MUD, ...sources.map((s) => s.srcDir)];
  for (const tree of trees) {
    if (!existsSync(tree)) continue;
    for (const file of packSrcFiles(tree)) {
      const base = file.split(/[\\/]/).pop() ?? "";
      if (LAMP_OBJECT_PATTERNS.some((p) => p.test(base))) {
        found.push(relative(REPO, file));
      }
    }
  }
  return found;
}

function lint(): void {
  const { readings: rs, rows, sources } = readings();
  const byPath = new Map(rs.map((r) => [r.row.path, r]));
  const failures: string[] = [];
  const warnings: string[] = [];

  const ratchet = (
    name: string,
    list: readonly string[],
    ceiling: number,
  ): void => {
    if (list.length > ceiling) {
      failures.push(
        `${name} has ${list.length} entries, over the ceiling of ` +
          `${ceiling}. The list may fall and may never rise.`,
      );
    }
  };

  // (a) the debt, and its ratchet
  ratchet(
    "UNDECLARED_INTERIOR_AMBIENT",
    UNDECLARED_INTERIOR_AMBIENT,
    UNDECLARED_INTERIOR_AMBIENT_CEILING,
  );
  const undeclared = rs.filter(
    (r) => !r.skyExposed && r.source === null && r.ambient > 0,
  );
  for (const r of undeclared) {
    if (UNDECLARED_INTERIOR_AMBIENT.includes(r.row.path)) continue;
    failures.push(
      `${r.row.file}: '${r.row.path}' is not open to the sky, emits ` +
        `${r.ambient} lumens of ambient light, and says nothing about ` +
        `where that light comes from. Every room's light has a named ` +
        `source (S2): give it a lamp or a hearth in \`props:\`, or ` +
        `\`ambientSource: sky\` + the opening it comes through, or delete ` +
        `the value and let daylight spill in through the door.`,
    );
  }
  for (const path of UNDECLARED_INTERIOR_AMBIENT) {
    const r = byPath.get(path);
    if (!r) {
      failures.push(
        `'${path}' is listed in UNDECLARED_INTERIOR_AMBIENT but is not an ` +
          `atmospheric row (moved? deleted?). A list of ghosts measures ` +
          `nothing.`,
      );
      continue;
    }
    if (r.skyExposed || r.source !== null || r.ambient === 0) {
      failures.push(
        `'${path}' now names a source — the debt is PAID. Delete its line ` +
          `from UNDECLARED_INTERIOR_AMBIENT; the ceiling falls with it.`,
      );
    }
  }

  // (b) a skylit interior names its opening, and the opening is real
  ratchet("SKYLIT_INTERIORS", SKYLIT_INTERIORS, SKYLIT_INTERIORS.length);
  for (const r of rs) {
    if (r.source !== "sky") continue;
    if (r.skyExposed) continue; // declaring what is already true: harmless
    const opening = r.row.data.ambientOpening;
    if (typeof opening !== "string" || opening === "") {
      failures.push(
        `${r.row.file}: \`ambientSource: sky\` on an enclosed room with no ` +
          `\`ambientOpening\`. Daylight reaching an enclosed room arrives ` +
          `THROUGH something; name the detail so a player can look at it.`,
      );
      continue;
    }
    const details = r.row.data.details;
    const ids =
      details && typeof details === "object"
        ? Object.keys(details as Record<string, unknown>)
        : [];
    // ⭐ …or a PANE in the room (cleanliness B18): a prop whose row answers
    // to the opening's word and composes the light conduit a Window is — a
    // thing you can look at, wash and shutter, which is a stronger claim
    // than a detail.
    const placed = Array.isArray(r.row.data.props) ? (r.row.data.props as unknown[]) : [];
    const paneIsTheOpening = placed.some((p) => {
      const path = typeof p === "string" ? p : ((p as { template?: string })?.template ?? null);
      const target = path ? rows.get(path) : undefined;
      const kw = target?.data.keywords;
      return (
        !!target &&
        target.class === "/platform/thing/Window" &&
        Array.isArray(kw) &&
        kw.includes(opening)
      );
    });
    if (!ids.includes(opening) && !paneIsTheOpening) {
      failures.push(
        `${r.row.file}: \`ambientOpening: ${opening}\` names no detail on ` +
          `this row (has: ${ids.join(", ") || "none"}). The opening must be ` +
          `a thing you can look at, or the claim is another number.`,
      );
    }
    if (!SKYLIT_INTERIORS.includes(r.row.path)) {
      failures.push(
        `'${r.row.path}' declares \`ambientSource: sky\` while enclosed and ` +
          `is not in SKYLIT_INTERIORS. Add the line with its reason and ` +
          `raise nothing — the ceiling IS the list.`,
      );
    }
  }

  // (c) the two other exception lists
  const listed = (
    kind: string,
    list: readonly string[],
    listName: string,
  ): void => {
    ratchet(listName, list, list.length);
    for (const r of rs) {
      if (r.source !== kind) continue;
      if (!list.includes(r.row.path)) {
        failures.push(
          `'${r.row.path}' declares \`ambientSource: ${kind}\` and is not ` +
            `in ${listName}. Add the line with its reason.`,
        );
      }
    }
    for (const path of list) {
      const r = byPath.get(path);
      if (!r) {
        failures.push(
          `'${path}' is listed in ${listName} but is not an atmospheric ` +
            `row. A list of ghosts measures nothing.`,
        );
      } else if (r.source !== kind) {
        failures.push(
          `'${path}' is listed in ${listName} but no longer declares ` +
            `\`ambientSource: ${kind}\`. Delete the line.`,
        );
      }
    }
  };
  listed("glow", INHERENT_GLOWS, "INHERENT_GLOWS");
  listed("none", DARK_UNDER_THE_SKY, "DARK_UNDER_THE_SKY");

  // (d) a gloomy calibration — WARNED, never failed
  for (const r of rs) {
    if (r.ambient === 0) continue;
    const scale = sizeScaleOf(r.row, rows);
    if (scale === null) continue;
    const lux = r.ambient / scale;
    if (lux >= LIT_LUX) continue;
    warnings.push(
      `${r.row.file}: ${r.ambient} lumens over ${scale.toFixed(1)} m² is ` +
        `${lux.toFixed(1)} lux — below 'lit'. Deliberate gloom is fine; a ` +
        `value copied from a room of another size is not.`,
    );
  }

  // (j) ⭐ a BLINDING calibration — FAILED (soak lane, 2026-12-10, #248).
  // An authored `ambientIntensity` is lumens over the room's own area; one
  // copied from a bigger room (or a real-world sunlight figure) reads above
  // the top band, and `look` at noon shows only glare. 99 rows shipped that
  // way for months, because clause (d) warns only in the other direction.
  // A row whose size is not knowable here (a room archetype each real room
  // sizes for itself) is skipped, as in (d). A calibration that reads below
  // blinding is an author's deliberate shade (the Hanging Wood's ride vs its
  // clearings) and stays.
  for (const r of rs) {
    if (r.ambient === 0) continue;
    const scale = sizeScaleOf(r.row, rows);
    if (scale === null) continue;
    const lux = r.ambient / scale;
    if (lux < BLINDING_LUX) continue;
    failures.push(
      `${r.row.file}: ${r.ambient} lumens over ${scale.toFixed(1)} m² is ` +
        `${lux.toFixed(0)} lux — blinding ("The glare here is hard to look ` +
        `into."). Under the sky, delete the value and the sky derives it; ` +
        `elsewhere, rescale it to what the room means.`,
    );
  }

  // (e) ⭐⭐ no lamp object anywhere
  const lampClasses = lampObjectClasses(sources);
  for (const f of lampClasses) {
    failures.push(
      `${f}: a class that IS a street lamp. ⭐⭐ The town's lamps are a ` +
        `PROPERTY of the street (\`lighting:\`) and prose beside it — ` +
        `nothing is minted (acceptance 6). If a later build wants ONE lamp ` +
        `smashed or climbed, that lamp becomes a prop at THAT spot; not ` +
        `41 of them on the chance.`,
    );
  }
  let publicLit = 0;
  for (const r of rs) {
    // ⭐ A street's lights are the town's; a room's own lights (W10) sit
    // beside the lanterns and candles a verb binds, so only a street is held
    // to "the service IS the light".
    if (r.row.data.lighting === undefined) continue;
    if (!composesMixin(r.row.class, "PublicLightingMixin", sources, new Map())) continue;
    publicLit++;
    for (const key of ["props", "adornments"] as const) {
      const placed = r.row.data[key];
      if (!Array.isArray(placed)) continue;
      for (const p of placed) {
        const path =
          typeof p === "string" ? p : ((p as { template?: string })?.template ?? null);
        if (!path) continue;
        const target = rows.get(path);
        if (!target) continue;
        if (
          composesMixin(target.class, "LightSourceMixin", sources, new Map())
        ) {
          failures.push(
            `${r.row.file}: a street declaring \`lighting\` also ` +
              `places '${path}', which emits light. The service IS the ` +
              `light; a lamp object beside it would be counted twice and ` +
              `would keep burning when the town stopped paying.`,
          );
        }
      }
    }
  }

  // (f) ⚠⚠ one sky for one world
  let profiles = 0;
  for (const row of rows.values()) {
    if (row.data.celestialProfile === undefined) continue;
    profiles++;
    failures.push(
      `${row.file}: authors \`celestialProfile\`. ⚠⚠ ` +
        `\`CelestialApi.skyFactorNow()\` is ONE memo for the whole realm, ` +
        `read synchronously by the light walk with no location in hand, so ` +
        `a second profile is silently wrong for every room it does not ` +
        `describe (envelope D1). Per-zone profiles are a named deferred ` +
        `seam — see time.md § Future work.`,
    );
  }

  // (g) ⚠ a furnace row that forgets `lit:` ships burning
  let furnaceRows = 0;
  for (const row of rows.values()) {
    if (!isBurnerRow(row, sources)) continue;
    // A KIND is never minted, so it never ships burning; each child states
    // its own `lit:` (thing-rows W5).
    if (row.abstract) continue;
    furnaceRows++;
    if (row.data.lit === undefined) {
      failures.push(
        `${row.file}: a furnace row with no \`lit:\`. ⚠ ` +
          `\`BurnerMixin.lit\` defaults TRUE, so this ships alight with ` +
          `its fuel draining — a lantern burning on a shop shelf nobody ` +
          `lit. Author \`lit: false\` (or \`true\`, and mean it).`,
      );
    }
  }

  // (h) ⛔⛔ a burner row with no POWER or no FUEL PATH is a dead object
  //
  // `maxBurnPowerW` and `fuelCapacityKg` both default to **0**, which is
  // not dangerous — it is INERT, which is worse, because an inert object
  // reads as fine in every test and is dead in a player's hands. A
  // burner needs two things to work: somewhere to put fuel (an authored
  // bed, a capacity a `stoke` can fill, or an `interiorBulk` interior a
  // `fill` can pour into — `Lamp.fuelSlot()` answers with the last) and a
  // power to burn it at.
  //
  // ⚠ This shipped TWICE in one week, which is the whole argument for the
  // clause: the general store's LANTERN (no bed, no slot, no tank) and —
  // independently, arriving from master — the chandlery CANDLE, which
  // carried the retired `reserves: { fuel: … }` instead. Both were lights
  // for sale, on a shelf, that could never be lit. Clause (g) above
  // catches the `lit:` default because it is *wrong*; this catches the
  // power/fuel defaults because they are *empty*.
  let fueled = 0;
  const initCache: Parameters<typeof chainInitializers>[2] = new Map();
  for (const row of rows.values()) {
    if (!isBurnerRow(row, sources)) continue;
    // ⭐ A KIND is never minted: its children are judged, on their
    // effective data (thing-rows W5, the `lantern` kind).
    if (row.abstract) continue;
    if (NO_FUEL_OF_ITS_OWN.includes(row.path)) continue;
    fueled++;
    const d = row.data as Record<string, unknown>;
    const bed = d.fuelBed as Record<string, number> | undefined;
    const bedKg =
      bed !== undefined && bed !== null && typeof bed === 'object'
        ? Object.values(bed).reduce((a, b) => a + Number(b), 0)
        : 0;
    const hasFuelPath =
      Number(d.fuelCapacityKg ?? 0) > 0 ||
      d.interiorBulk === true ||
      bedKg > 0;
    if (!hasFuelPath) {
      failures.push(
        `${row.file}: a burner row with nowhere to put fuel. ⚠ ` +
          `\`fuelCapacityKg\` defaults to 0 and no \`fuelBed\` / ` +
          `\`interiorBulk\` is authored, so nothing can be stoked into it ` +
          `and nothing poured in — \`ignite\` will answer *"There is no ` +
          `fuel in it. Stoke it first."* forever. Author a ` +
          `\`fuelCapacityKg\` (stoked), or \`interiorBulk: true\` with an ` +
          `\`interiorCapacity\` (filled), or a charged \`fuelBed\` (a ` +
          `torch, which IS its fuel).`,
      );
    }
    // ⭐ The class's own initializer counts: `Lamp` burns at 300 W (a pint
    // a night), and a lantern row that states no power burns at that.
    const classPower = chainInitializers(row.class, sources, initCache).get('maxBurnPowerW');
    if (!(Number(d.maxBurnPowerW ?? (typeof classPower === 'number' ? classPower : 0)) > 0)) {
      failures.push(
        `${row.file}: a burner row with no \`maxBurnPowerW\`. ⚠ it ` +
          `defaults to 0, so this burns at no power: no heat, no light and ` +
          `no exhaust, however much fuel is in it. The vessel's ceiling is ` +
          `the one number only the row knows.`,
      );
    }
  }

  // (i) ⭐ a row the sky lights types no color of its own (place-rows D3)
  let skyLit = 0;
  for (const r of readings(true).readings) {
    if (!isAmbientLitRow(r.row, sources)) continue;
    // A kind is read for its color too (it reaches every child); only a
    // place is counted.
    if (!r.row.abstract && (r.source === "sky" || (r.source === null && r.skyExposed))) skyLit++;
    const f = skyColorFinding(r);
    if (f) failures.push(f);
  }

  for (const w of warnings) console.warn(`  ⚠ ${w}\n`);
  if (failures.length) {
    console.error(`\n✖ lint:light-sources — ${failures.length} finding(s):\n`);
    for (const f of failures) console.error(`  ${f}\n`);
    process.exit(1);
  }
  const sky = rs.filter((r) => r.skyExposed).length;
  console.log(
    `check-light-sources: ${rs.length} atmospheric row(s) — ${sky} follow ` +
      `the sky by derivation; ` +
      `${SKYLIT_INTERIORS.length} skylit interior(s), ` +
      `${INHERENT_GLOWS.length} inherent glow(s), ` +
      `${DARK_UNDER_THE_SKY.length} dark under the sky; ` +
      `${UNDECLARED_INTERIOR_AMBIENT.length}/` +
      `${UNDECLARED_INTERIOR_AMBIENT_CEILING} undeclared interior(s) ` +
      `outstanding; ${publicLit} street(s) publicly lit and no lamp object ` +
      `anywhere; ${profiles} celestial profile(s) authored; ` +
      `${furnaceRows} furnace row(s) all declare \`lit:\`; ` +
      `${fueled} carry both a fuel path and a power ` +
      `(${NO_FUEL_OF_ITS_OWN.length} exempt — no fuel of its own); ` +
      `${skyLit} sky-lit place(s), none typing a color of its own.`,
  );
}

function main(): void {
  const mode = process.argv.find((a) => a.startsWith("--")) ?? "--lint";
  if (mode === "--report") return report();
  if (mode === "--seed") return seed();
  if (mode === "--fix") return fix();
  lint();
}

if (process.argv[1] && /check-light-sources\.ts$/.test(process.argv[1])) main();
