/**
 * Part (thing-rows D11) — a head is not a tool; fitted, the axe is, and
 * keeps the head's edge and name.
 *
 * A loose axe head fells nothing: `Part` composes no `ToolMixin`, so it
 * offers no capability and the recipe gather never puts it in the tool
 * pool. Made into an axe — the head and a helve through the real
 * `CraftingApi.craft` — the whole is a `Tool`, its head line carries the
 * head's own keenness (the edge `sharpen` honed or the work dulled) and
 * the proper name the head bore.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../api/crafting';
import type { CraftOutcome } from '../../../api/crafting';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { WorldClockApi } from '../../../api/worldclock';
import { MixinApi } from '../../../api/mixin';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Quantity } from '../../../lib/quantity';
import Metal from '../../../lib/material/Metal';
import Part from '../Part';
import Tool from '../Tool';
import RecipeCatalogue from '../../idea/catalogue/RecipeCatalogue';
import { Template } from '../../../lib/stuff/Template';
import { Idea } from '../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { ThermalMixin } from '../../../lib/thermal/Thermal';
import { installDryingAir } from '../../../lib/material/__tests__/drying-air';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { rememberJoint } from '../../../lib/craft/__tests__/joint-fixtures';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomPart';
}
class TestSmith extends ThermalMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'TestSmithPart';
}

const IRON = '/nature/idea/material/_test/pt-iron';
const ASH = '/nature/idea/material/_test/pt-ash';
const AXE = '/x/thing/axe';
const HEAD = '/x/thing/axe-head';
const HELVE = '/x/thing/helve';

let room: TestRoom;
let smith: TestSmith;

function registerMaterial(path: string, name: string, tags: string[], h: number, t: number): void {
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName(name);
    m.setTags(tags);
    m.setHardness(Quantity.of(h, 'MPa'));
    m.setToughness(Quantity.of(t, 'MJ/m³'));
    return m;
  }, path);
}

function mat(path: string): Metal {
  return StuffApi.findByTemplatePath<Metal>(path) as unknown as Metal;
}

const BILL = {
  parts: [
    { part: 'head', template: HEAD, count: 1, role: 'structural' as const, material: IRON, form: 'bladed' },
    { part: 'helve', template: HELVE, count: 1, role: 'structural' as const, material: ASH },
  ],
  joints: [{ key: 'hafting', method: '/platform/joints/wedged', members: ['head', 'helve'] }],
};

function axeRow(): Tool {
  const t = makeStuff(() => new Tool());
  t.setKeywords(['axe']);
  t.setCapabilities(['felling']);
  t.setBill(BILL);
  return t;
}

async function head(): Promise<Part> {
  const p = makeStuff(() => new Part());
  p.setMaterial(mat(IRON));
  p.setMass(Quantity.of(1.6, 'kg'));
  p.setKeywords(['axe-head', 'head']);
  await p.setConstructionForm('bladed');
  return p;
}

function helve(): Part {
  const p = makeStuff(() => new Part());
  p.setMaterial(mat(ASH));
  p.setMass(Quantity.of(0.8, 'kg'));
  p.setKeywords(['helve']);
  return p;
}

function as<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(smith);
    return fn();
  }, { acting: { boundary: 'test' } }) as unknown as Promise<T>;
}

beforeEach(async () => {
  const recipes: Record<string, unknown>[] = [];
  StuffApi.clearAll();
  installDryingAir();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) => {
    if (col === 'documents' && query.kind === 'recipe') {
      return recipes.map((d) => ({
        path: `/x/recipes/${String(d.recipeId)}`,
        owner: '/x',
        kind: 'recipe',
        data: d,
      })) as never;
    }
    return [] as never;
  });
  WorldClockApi._setNowProviderForTesting(() => 1000);
  registerMaterial(IRON, 'iron', ['metal', 'ferrous'], 600, 200);
  registerMaterial(ASH, 'ash', ['wood', 'organic'], 40, 60);
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path === AXE) return axeRow() as never;
    throw new Error(`unexpected clone ${path}`);
  });
  rememberJoint('/platform/joints/wedged', {
    key: 'wedged',
    portability: 'hand',
    competence: null,
    reversible: 'effort',
    strength: 0.6,
    structuralRecovery: 1,
    fastenerRecovery: 0,
    tightenable: true,
    failure: 'parted',
  });
  vi.spyOn(Template, 'findByPath').mockImplementation(async (p: string) => {
    if (p === AXE) return { path: p, class: '/platform/thing/Tool', data: { bill: BILL } } as never;
    return null as never;
  });
  recipes.push({
    recipeId: 'axe',
    name: 'axe',
    keywords: ['axe'],
    inputSlots: [
      { slot: 'head', category: 'metal', minGrade: 'poor', kind: 'item', count: 1 },
      { slot: 'helve', category: 'wood', minGrade: 'poor', kind: 'item', count: 1 },
    ],
    toolCapabilities: [],
    outputTemplate: AXE,
    outputMaterial: '',
    outputApplication: 'tangible',
  });
  await makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue').warm();
  room = makeStuff(() => new TestRoom());
  smith = makeStuff(() => new TestSmith());
  ContainmentApi.move(smith, room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('Part — a head is not a tool', () => {
  it('a loose head offers no capability, and is a made, edged, nameable thing', async () => {
    const h = await head();
    expect(MixinApi.isTool(h)).toBe(false);
    expect(MixinApi.isCrafted(h)).toBe(true);
    expect(MixinApi.isKeen(h)).toBe(true);
    expect(MixinApi.isNamed(h)).toBe(true);
  });

  it('⭐ fitted, the axe is a tool, and keeps the head\'s edge and name', async () => {
    const h = await head();
    h.setName('Old Bite');
    h.setKeenness(0.6);
    ContainmentApi.move(h, smith);
    ContainmentApi.move(helve(), smith);
    const out = await as<CraftOutcome>(() => CraftingApi.craft({ recipeRef: 'axe', makerMode: 'self' }));
    if (!out.ok) throw new Error(`craft declined: ${JSON.stringify(out)}`);
    const axe = out.output as unknown as Tool;
    expect(MixinApi.isTool(axe)).toBe(true);
    expect(axe.hasCapability('felling')).toBe(true);
    expect(axe.getParts().map((l) => l.part)).toEqual(['head', 'helve']);
    expect(axe.lineKeenness('head')).toBeCloseTo(0.6, 6);
    expect(axe.getKeenness()).toBeCloseTo(0.6, 6);
    expect(axe.getName()).toBe('Old Bite');
  });
});
