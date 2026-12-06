/**
 * The carpentry trade's instrument and its rows.
 *
 *  1. ⭐⭐ **The sawmill's rate is the river's.** One class, two rungs: the
 *     pit saw cuts at its authored rate whatever the weather, the water
 *     sawmill at the power reaching the blade — so it is SLOWER at low
 *     flow, and with no race beside it it does not cut at all (it never
 *     falls back to hand speed).
 *  2. the yield arithmetic: a length off a bole is so many boards, and
 *     two in three of that when it is quartered;
 *  3. the rows the arithmetic and the verbs lean on, held to the code.
 */

import { WaterPoweredMixin } from '@saxonberg/server/mud/lib/supply/WaterPowered';
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import Sawmill from '../thing/Sawmill';
import LoftedSawmill from '../thing/LoftedSawmill';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import Blank from '../thing/Blank';
import Board from '../thing/Board';
import { BOARD_KG, QUARTER_YIELD } from '../thing/Sawmill';
const boardsFrom = (kg: number, u: number, q: boolean): number => makeStuff(() => new Sawmill()).boardsFrom(kg, u, q);
const kerfSawdustKg = (b: number, q: boolean, k: number): number => makeStuff(() => new Sawmill()).kerfSawdustKg(b, q, k);
import Sawdust from '../thing/Sawdust';
import Timber from '@saxonberg/server/mud/platform/thing/Timber';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import Material from '@saxonberg/server/mud/lib/material/Material';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';

const here = dirname(fileURLToPath(import.meta.url));
const PACK = join(here, '..', '..');
const ROWS = join(PACK, 'content', 'trade', 'carpentry', 'thing');
const RECIPES = join(PACK, 'content', 'recipes');

interface Row {
  class?: string;
  data?: Record<string, unknown>;
}
interface RecipeRow {
  recipeId: string;
  outputTemplate: string;
  discipline: string;
  toolCapabilities?: string[];
  requiresHeatK?: number;
  inputSlots: Array<{ slot: string; category: string; count?: number; kind?: string }>;
}

// A row sits in its family's folder when it has one (row-folders W4: the timber/ family).
const rowFile = (name: string): string =>
  [join(ROWS, `${name}.yaml`), join(ROWS, 'timber', `${name}.yaml`)].find((f) => existsSync(f)) ?? join(ROWS, `${name}.yaml`);
const row = (name: string): Row =>
  YAML.parse(readFileSync(rowFile(name), 'utf8')) as Row;
const recipes = (): RecipeRow[] =>
  readdirSync(RECIPES)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => ({
      ...(YAML.parse(readFileSync(join(RECIPES, f), 'utf8')) as RecipeRow),
      // The file name IS the recipe's word (its path's leaf).
      recipeId: f.replace(/\.yaml$/, ''),
    }));

/** A room sibling that answers the power shape — never a ControlStructure. */
class FakeRace extends WaterPoweredMixin(Good) {
  public override generationW(flowM3S: number): number {
    return 1000 * 9.81 * 6 * flowM3S * 0.85;
  }
  public override getReachRef(): string {
    return 'delight:flats';
  }
}

function fromRow(name: string): Sawmill {
  const d = row(name).data!;
  const s = makeStuff(() => new Sawmill());
  s.setCapabilities(d.capabilities as string[]);
  s.throughputKgPerHour = Number(d.throughputKgPerHour);
  s.kgPerHourPerKw = Number(d.kgPerHourPerKw);
  s.maxThroughputKgPerHour = Number(d.maxThroughputKgPerHour);
  return s;
}

let room: Place;

beforeEach(() => {
  StuffApi.clearAll();
  WorldClockApi._resetForTesting();
  room = makeStuff(() => new Place());
});

describe('the sawmill — one class, two rungs, and the rate is the river\'s', () => {
  it('⭐⭐ a water sawmill is SLOWER at low flow', async () => {
    const mill = fromRow('sawmill');
    await ContainmentApi.move(mill as never, room as never);
    await ContainmentApi.move(makeStuff(() => new FakeRace()) as never, room as never);

    mill._setCachedPowerW(10_000); // a spring river: 10 kW at the blade
    const spring = mill.sawMs(24);
    mill._setCachedPowerW(2_000); // a dry August: 2 kW
    const august = mill.sawMs(24);

    expect(Number.isFinite(spring)).toBe(true);
    expect(august).toBeGreaterThan(spring);
    // Linear in the power below the frame's ceiling.
    expect(august / spring).toBeCloseTo(5, 5);
  });

  it('a flood does not drive the blades past the frame', async () => {
    const mill = fromRow('sawmill');
    await ContainmentApi.move(mill as never, room as never);
    await ContainmentApi.move(makeStuff(() => new FakeRace()) as never, room as never);
    mill._setCachedPowerW(1_000_000);
    expect(mill.ratePerHourNow()).toBe(mill.maxThroughputKgPerHour);
  });

  it('⚠ a sawmill with no race does not cut — it never falls back to hand speed', async () => {
    const mill = fromRow('sawmill');
    await ContainmentApi.move(mill as never, room as never);
    expect(mill.availablePowerW()).toBe(0);
    expect(mill.ratePerHourNow()).toBe(0);
    expect(mill.sawMs(24)).toBe(Number.POSITIVE_INFINITY);
  });

  it('⭐ the pit saw cuts at its own rate whatever the river is doing', async () => {
    const pit = fromRow('pit-saw');
    await ContainmentApi.move(pit as never, room as never);
    expect(pit.runsOnWater()).toBe(false);
    expect(pit.ratePerHourNow()).toBe(30);
    // 24 kg at 30 kg an hour is 48 game-minutes.
    expect(pit.sawMs(24)).toBe(48 * 60 * 1000);
  });

  it('both rungs offer `sawing` — the capability the view defaults on', () => {
    for (const name of ['sawmill', 'pit-saw']) {
      expect(row(name).data!.capabilities).toEqual(['sawing']);
    }
    // ⭐ Only the mill has a loft: the pit saw is a blade (no compartment),
    // the water sawmill the Sawmill with a drying loft composed on top.
    expect(row('pit-saw').class).toBe('/trade/carpentry/thing/Sawmill');
    expect(row('sawmill').class).toBe('/trade/carpentry/thing/LoftedSawmill');
    expect(MixinApi.isChambered(makeStuff(() => new Sawmill()))).toBe(false);
    expect(MixinApi.isChambered(makeStuff(() => new LoftedSawmill()))).toBe(true);
    expect(LoftedSawmill.commandContributions.peers).toContain(
      'trade/carpentry/cmd/carpentry/saw.yaml',
    );
  });
});

describe('the cut — how many boards a log gives', () => {
  it('a length off a bole through-sawn, and quartered', () => {
    expect(boardsFrom(24, BOARD_KG, false)).toBe(4);
    // ⭐ Quartering wastes the wedges: two boards in three.
    expect(boardsFrom(24, BOARD_KG, true)).toBe(Math.floor(4 * QUARTER_YIELD));
    expect(boardsFrom(24, BOARD_KG, true)).toBeLessThan(boardsFrom(24, BOARD_KG, false));
  });

  it('a piece smaller than a board gives none', () => {
    expect(boardsFrom(3, BOARD_KG, false)).toBe(0);
  });

  it('⭐ both board rows weigh what the arithmetic divides by, and are sawn', () => {
    const d = row('board').data!;
    // A `Board` — Timber that affords `carve`, like the riven blank.
    expect(row('board').class).toBe('/trade/carpentry/thing/Board');
    expect(d.mass).toBe(BOARD_KG);
    expect(d.constructionForm).toBe('sawn');
    // ⭐ A quartered board IS a board — it extends the row (so `fit` takes
    // it where a board was) and overrides only what quartering changes:
    // its look, and the authored field that makes it a different stack.
    const q = row('quartered-board') as { extends?: string; class?: string; data?: Record<string, unknown> };
    expect(q.extends).toBe('/trade/carpentry/thing/timber/board');
    expect(q.class).toBeUndefined();
    expect(q.data!.mass).toBeUndefined();
    expect(q.data!.quarterSawn).toBe(true);
    expect(d.quarterSawn).toBeUndefined();
  });
});

describe('⭐ sawdust by kerf (storage-and-ice D18)', () => {
  it('the dust grows with the cuts, and quartering doubles them', () => {
    // 24 kg through-sawn at a 4 mm kerf: four cuts of a 25 mm board.
    expect(kerfSawdustKg(4, false, 0.004)).toBeCloseTo(3.84, 9);
    expect(kerfSawdustKg(8, false, 0.004)).toBeCloseTo(7.68, 9);
    expect(kerfSawdustKg(2, true, 0.004)).toBeCloseTo(kerfSawdustKg(4, false, 0.004), 9);
    expect(kerfSawdustKg(4, false, 0.003)).toBeLessThan(kerfSawdustKg(4, false, 0.005));
  });

  it('⭐⭐ mass is conserved to the gram: boards × board + dust = boards × BOARD_KG', () => {
    // The boards are lighter by exactly what is minted (whole kilograms —
    // a heap's unit is a kilogram), as `finishSaw` does it.
    for (const [boards, quarter, kerf] of [[4, false, 0.004], [2, true, 0.004], [4, false, 0.005], [1, false, 0.003]] as const) {
      const dust = Math.round(kerfSawdustKg(boards, quarter, kerf));
      const boardKg = dust > 0 ? BOARD_KG - dust / boards : BOARD_KG;
      expect(Math.round((boards * boardKg + dust) * 1000)).toBe(boards * BOARD_KG * 1000);
    }
  });

  it('the two saws author their kerf, and an unauthored saw cuts 4 mm', () => {
    expect(row('sawmill').data!.kerfM).toBe(0.003);
    expect(row('pit-saw').data!.kerfM).toBe(0.005);
    expect(makeStuff(() => new Sawmill()).getKerfM()).toBe(0.004);
  });

  it('the heap is a kilogram a unit, of sawdust, and wet dust is its own heap', () => {
    const d = row('sawdust');
    expect(d.class).toBe('/trade/carpentry/thing/Sawdust');
    expect(d.data!.mass).toBe(1);
    expect(d.data!._materialPath).toBe('/stuff/idea/material/wood/sawdust');
    const a = makeStuff(() => new Sawdust());
    const b = makeStuff(() => new Sawdust());
    const c = makeStuff(() => new Sawdust());
    for (const x of [a, b, c]) stampTemplatePathForTest(x, '/trade/carpentry/thing/sawdust');
    expect(a.canMergeWith(c)).toBe(true);
    b.wet(0.9);
    expect(a.getWetnessBand()).not.toBe(b.getWetnessBand());
    // ⭐ The band veto is the class's own: a soaked heap stays a soaked heap.
    expect(a.canMergeWith(b)).toBe(false);
  });
});

describe('the rows the verbs lean on', () => {
  it('⭐ the riven blank affords `carve` — and still offers the kernel `fit`', () => {
    expect(row('riven-blank').class).toBe('/trade/carpentry/thing/Blank');
    // riven by the `riven-timber` kind it extends (thing-rows W9)
    expect((row('riven-blank') as { extends?: string }).extends).toBe('/stuff/thing/kind/riven-timber');
    const peers = Blank.commandContributions.peers ?? [];
    // ⭐ To whoever HOLDS it (`environment`), not `self` — a carried blank
    // afforded nothing until the review pass.
    expect(Blank.commandContributions.environment).toContain('platform/cmd/crafting/carve.yaml');
    expect(peers).toContain('platform/cmd/crafting/carve.yaml');
    // ⚠ Base-class statics SHADOW: Timber's own peers must be carried.
    for (const v of Timber.commandContributions.peers ?? []) expect(peers).toContain(v);
  });

  it('⭐ a sawn board affords `carve` too — the part keeps the board\'s grain', () => {
    const peers = Board.commandContributions.peers ?? [];
    expect(Board.commandContributions.environment).toContain('platform/cmd/crafting/carve.yaml');
    expect(peers).toContain('platform/cmd/crafting/carve.yaml');
    for (const v of Timber.commandContributions.peers ?? []) expect(peers).toContain(v);
  });

  it('the sawmill affords `saw` to the room and to whoever holds it', () => {
    expect(Sawmill.commandContributions.peers).toContain('trade/carpentry/cmd/carpentry/saw.yaml');
    expect(Sawmill.commandContributions.environment).toContain('trade/carpentry/cmd/carpentry/saw.yaml');
  });

  it('every recipe is carpentry and outputs a row this pack ships', () => {
    const rs = recipes();
    expect(rs.length).toBeGreaterThan(10);
    for (const r of rs) {
      expect(r.discipline).toBe('carpentry');
      expect(r.outputTemplate.startsWith('/trade/carpentry/thing/')).toBe(true);
      const leaf = r.outputTemplate.replace('/trade/carpentry/thing/', '');
      expect(existsSync(join(ROWS, `${leaf}.yaml`))).toBe(true);
    }
  });

  it('⭐ AC 18: the pick haft is a woodworker\'s — carved, under carpentry', () => {
    const haft = recipes().find((r) => r.recipeId === 'pick-haft')!;
    expect(haft.discipline).toBe('carpentry');
    expect(haft.toolCapabilities).toEqual(['cutting']);
    expect(row('pick-haft').data!._materialPath).toBe('/stuff/idea/material/wood/ash');
  });

  it('⭐ the carvings are one piece of wood and an edge — no heat, no second piece', () => {
    const carvings = ['pick-haft', 'axe-haft', 'handle', 'peg', 'dowel', 'leg', 'rail', 'mallet'];
    const byId = new Map(recipes().map((r) => [r.recipeId, r]));
    for (const id of carvings) {
      const r = byId.get(id)!;
      expect(r.toolCapabilities, id).toEqual(['cutting']);
      expect(r.requiresHeatK ?? 0, id).toBe(0);
      expect(r.inputSlots, id).toHaveLength(1);
      expect(r.inputSlots[0]!.category, id).toBe('wood');
    }
  });

  it('⭐ the frame\'s bill and its recipe are one declaration', () => {
    const bill = row('frame').data!.bill as {
      parts: Array<{ part: string; count: number; role: string }>;
      joints: Array<{ method: string; fastener?: string }>;
    };
    const recipe = recipes().find((r) => r.recipeId === 'frame')!;
    for (const p of bill.parts) {
      const slot = recipe.inputSlots.find((s) => s.slot === p.part);
      expect(slot, p.part).toBeDefined();
      expect(slot!.count ?? 1, p.part).toBe(p.count);
    }
    expect(bill.joints[0]!.method).toBe('/trade/carpentry/joints/pegged');
    expect(bill.joints[0]!.fastener).toBe('peg');
    // The pegged joint is driven — and the trade carves the mallet.
    expect(recipe.toolCapabilities).toEqual(['driving']);
    expect(row('mallet').data!.capabilities).toEqual(['driving']);
  });

  it('⭐⭐ AC 21: the froe is a smith\'s blade on a carved handle, wedged — by hand', () => {
    const froe = row('froe').data!;
    expect(froe.capabilities).toEqual(['riving']);
    const bill = froe.bill as {
      parts: Array<{ part: string; template: string }>;
      joints: Array<{ method: string }>;
    };
    expect(bill.parts.map((p) => p.template).sort()).toEqual([
      '/trade/carpentry/thing/timber/handle',
      '/trade/smithing/thing/part/froe-blade',
    ]);
    expect(bill.joints[0]!.method).toBe('/platform/joints/wedged');
    // No tool: wedged is the by-hand joint.
    expect(recipes().find((r) => r.recipeId === 'froe')!.toolCapabilities).toEqual([]);
  });
});

describe('⭐ the one sawing engine — the saw is claimed on both rungs (controller-liquidity C6)', () => {
  let oakSeq = 0;
  function oakLength(kg: number): Good {
    const wood = makeStuffAtPath(() => {
      const m = new Material();
      m.setName('oak');
      m.setTags(['wood']);
      return m;
    }, `/stuff/idea/material/wood/_oak-${++oakSeq}`);
    const g = makeStuff(() => new Timber());
    g.setMaterial(wood as never);
    g.setMass(Quantity.of(kg, 'kg'));
    return g as unknown as Good;
  }

  it('the pit saw is held from begin to landing, and a second log is refused while it runs', async () => {
    const pit = fromRow('pit-saw');
    await ContainmentApi.move(pit as never, room as never);
    const sawyer = makeStuff(() => new Place());
    const log = oakLength(24);
    await ContainmentApi.move(log as never, room as never);
    const plan = await pit.sawPlan(sawyer as never, log as never, { quarter: false });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.facts.unattended).toBe(false);
    expect(plan.facts.boards).toBe(4);
    expect(pit.isSawing()).toBe(false); // planning claims nothing
    plan.onBegin?.();
    expect(pit.isSawing()).toBe(true);
    const second = await pit.sawPlan(sawyer as never, oakLength(24) as never, { quarter: false });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toBe('already-sawing');
    plan.onAbort?.('cancelled');
    expect(pit.isSawing()).toBe(false);
  });

  it('a cut whose log went under it lands as `gone` — said, never silent — and hands the saw back', async () => {
    const pit = fromRow('pit-saw');
    await ContainmentApi.move(pit as never, room as never);
    const log = oakLength(24);
    await ContainmentApi.move(log as never, room as never);
    const plan = await pit.sawPlan(makeStuff(() => new Place()) as never, log as never, { quarter: false });
    if (!plan.ok) throw new Error('expected a plan');
    plan.onBegin?.();
    await StuffApi.destruct(log as never);
    const out = await plan.onComplete();
    expect(out).toEqual({ ok: true, facts: { kind: 'gone' } });
    expect(pit.isSawing()).toBe(false);
  });

  it('too small, quartered: the refusal carries the cut', async () => {
    const pit = fromRow('pit-saw');
    const out = await pit.sawPlan(makeStuff(() => new Place()) as never, oakLength(8) as never, { quarter: true });
    expect(out).toEqual({ ok: false, reason: 'too-small', facts: { quarter: true } });
  });
});
