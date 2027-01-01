/**
 * AssembledMixin — a thing made of parts that keep their identity
 * (assembly D3, D7). The record, the routes wear takes, and the two
 * different ways a thing stops being whole: a member FAILS, or a joint
 * goes SLACK with every member sound.
 */
import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Tool from '../../../platform/thing/Tool';
import Assembly from '../../../platform/thing/Assembly';
import Material from '../../material/Material';
import Metal from '../../material/Metal';
import Wood from '../../../platform/idea/material/Wood';
import { MaterialApi } from '../../../api/material';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import { Construction } from '../../material/Construction';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import type { PartLine } from '../Assembled';
import { Template } from '../../stuff/Template';
import { TemplatePaths } from '../../paths';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { rememberJoint } from './joint-fixtures';
import { rememberShippedJoints } from './joint-fixtures';

function material(
  path: string,
  hardness: number,
  toughness: number,
  make: () => Wood | Metal = () => new Wood(),
): Material {
  const m = makeStuff(make);
  m.setHardness(Quantity.of(hardness, 'MPa'));
  m.setToughness(Quantity.of(toughness, 'MJ/m³'));
  stampTemplatePathForTest(m, path);
  return m;
}

const IRON = '/nature/idea/material/test/iron';
const ASH = '/nature/idea/material/test/ash';

function line(part: string, mat: string, over: Partial<PartLine> = {}): PartLine {
  return {
    part,
    template: `/x/thing/${part}`,
    count: 1,
    role: 'structural',
    material: mat,
    grade: 'fair',
    condition: 1,
    failed: 0,
    makers: [],
    ...over,
  };
}

function pick(): Tool {
  const t = makeStuff(() => new Tool());
  t.recordAssembly(
    [line('head', IRON), line('haft', ASH)],
    [{ key: 'hafting', method: '/platform/joints/wedged', members: ['head', 'haft'], tension: 1, maker: '' }],
  );
  return t;
}

beforeEach(() => {
  rememberShippedJoints();
  StuffApi.clearAll();
  material(IRON, 600, 200, () => new Metal());
  material(ASH, 40, 60);
});
afterEach(() => StuffApi.clearAll());

describe('AssembledMixin', () => {
  it('⭐ a one-piece tool wears its own gauge — no record is made (repair D4)', () => {
    const knife = makeStuff(() => new Tool());
    expect(knife.isOnePiece()).toBe(true);
    knife.wear(0.25);
    expect(knife.getParts()).toEqual([]);
    expect(knife.getCondition()).toBeCloseTo(0.75, 6);
  });

  it('⭐ routes a jar to the part that gives first — the haft, never the head', () => {
    const p = pick();
    p.wear(0.3, 'shock');
    expect(p.getLine('haft')!.condition).toBeCloseTo(0.7, 6);
    expect(p.getLine('head')!.condition).toBe(1);
    expect(p.getCondition()).toBeCloseTo(0.7, 6);
  });

  it('⭐ a member that wears through FAILS, names itself, and breaks the whole', () => {
    const p = pick();
    for (let i = 0; i < 10; i++) p.wear(0.1, 'shock');
    const haft = p.getLine('haft')!;
    expect(haft.failed).toBe(1);
    expect(p.failedLines().map((l) => l.part)).toEqual(['haft']);
    expect(p.isBroken()).toBe(true);
    expect(p.getCondition()).toBe(0);
    // The head was never touched.
    expect(p.getLine('head')!.failed).toBe(0);
  });

  it('⭐⭐ a joint can go slack with every member sound — and that is a leak', () => {
    const p = pick();
    p.slackenJoint('hafting', 0.6);
    expect(p.failedLines()).toEqual([]);
    expect(p.slackJoints().map((j) => j.key)).toEqual(['hafting']);
    // ⭐ The leak is a SHARE of what it holds an hour (matter-model-overlaps D4).
    expect(p.jointLeakShare()).toBeCloseTo(0.1, 9);
    p.tightenJoint('hafting', '/someone');
    expect(p.jointLeakShare()).toBe(0);
    expect(p.getJoints()[0]!.maker).toBe('/someone');
  });

  it('replaces ONE member of a set by arithmetic, and re-makes its joints under the new hand', () => {
    const cask = makeStuff(() => new Assembly());
    cask.recordAssembly(
      [line('stave', ASH, { count: 30, failed: 2, condition: 0.8, plural: 'staves' })],
      [{ key: 'hooping', method: '/trade/coopering/joints/hooped', members: ['stave'], tension: 0.4, maker: '/cooper' }],
    );
    cask.replaceMembers('stave', 2, { material: ASH, grade: 'poor', maker: '/me' });
    const staves = cask.getLine('stave')!;
    expect(staves.failed).toBe(0);
    // (0.8 × 28 + 2) / 30
    expect(staves.condition).toBeCloseTo((0.8 * 28 + 2) / 30, 6);
    expect(staves.grade).toBe('poor'); // weakest link
    expect(staves.makers).toEqual(['/me']);
    expect(cask.getJoints()[0]!.tension).toBe(1);
    expect(cask.getJoints()[0]!.maker).toBe('/me');
  });

  it('a count-1 line becomes what was fitted', () => {
    const p = pick();
    for (let i = 0; i < 10; i++) p.wear(0.1, 'shock');
    p.replaceMembers('haft', 1, { material: IRON, grade: 'fine', maker: '/me' });
    const haft = p.getLine('haft')!;
    expect(haft).toMatchObject({ failed: 0, condition: 1, material: IRON, grade: 'fine' });
    expect(p.isBroken()).toBe(false);
  });

  it('a FOUND thing reads its bill at defaults and materializes it on first use', () => {
    const t = makeStuff(() => new Tool());
    t.setBill({
      parts: [
        { part: 'head', template: '/x/thing/head', count: 1, role: 'structural', material: IRON },
        { part: 'haft', template: '/x/thing/haft', count: 1, role: 'structural', material: ASH },
      ],
      joints: [{ key: 'hafting', method: '/platform/joints/wedged', members: ['head', 'haft'] }],
    });
    expect(t.getParts().map((l) => l.part)).toEqual(['head', 'haft']);
    t.wear(0.2, 'shock');
    expect(t.getLine('haft')!.condition).toBeCloseTo(0.8, 6);
    expect(t.getLine('head')!.material).toBe(IRON);
  });

  it('refuses a malformed bill on the setter', () => {
    const t = makeStuff(() => new Tool());
    expect(() => t.setBill({ parts: [{ part: 'x', template: '/x', count: 1, role: 'decorative' }] })).toThrow();
  });

  it('⭐ the part that ANSWERS a blow is the best resister — a hide face to an edge', () => {
    // A riven board against a sawn one under a blow: the construction axis
    // decides, through the stock form's integrity, not a special case.
    const scores = MaterialApi.resistanceTo('blunt', [
      { material: StuffApi.findByTemplatePath<Material>(ASH)!, construction: Construction.of('riven') },
      { material: StuffApi.findByTemplatePath<Material>(ASH)!, construction: Construction.of('sawn') },
    ]);
    expect(scores[1]! / scores[0]!).toBeCloseTo(0.7, 6);
    const shield = makeStuff(() => new Assembly());
    shield.recordAssembly(
      [
        line('board', ASH, { form: 'riven' }),
        line('face', IRON, { role: 'facing', form: 'hide' }),
      ],
      [],
    );
    expect(shield.partAnswering('edge')!.part).toBe('face');
  });

  it('⭐ green work WARPS once it has dried in place — a member fails and says so', () => {
    const oak = StuffApi.findByTemplatePath<Wood>(ASH)!;
    oak.seasoningDays = 100;
    oak.greenShrinkage = 0.1;
    let nowS = 1_000_000;
    WorldClockApi._setNowProviderForTesting(() => nowS);
    const t0 = WorldClockApi.getNow().rawValue();
    const cask = makeStuff(() => new Assembly());
    cask.recordAssembly(
      [line('stave', ASH, { count: 30, plural: 'staves', green: true, greenAt: t0 })],
      [{ key: 'hooping', method: '/trade/coopering/joints/hooped', members: ['stave'], tension: 1, maker: '' }],
    );
    expect(cask.failedLines()).toEqual([]);
    // Push the game clock well past a tenth of the seasoning time.
    while (WorldClockApi.getNow().rawValue() - t0 < 11 * 86_400) nowS += 10_000_000;
    const staves = cask.getLine('stave')!;
    expect(staves.warped).toBe(true);
    expect(staves.failed).toBe(1);
    expect(cask.getJoints()[0]!.tension).toBeLessThan(0.5);
    // One warped (failed) stave and one slack hoop: 0.4 + 0.1 of what it holds an hour.
    expect(cask.jointLeakShare()).toBeCloseTo(0.5, 9);
    WorldClockApi._resetForTesting();
  });

  it('⭐ the joints term — slack joints and failed structural members, each at its own share (D4)', () => {
    const cask = makeStuff(() => new Assembly());
    cask.recordAssembly(
      [line('stave', ASH, { count: 30, plural: 'staves' }), line('head', ASH, { count: 2, role: 'structural' })],
      [
        { key: 'hooping', method: '/trade/coopering/joints/hooped', members: ['stave'], tension: 1, maker: '' },
        { key: 'heading', method: '/trade/coopering/joints/hooped', members: ['head'], tension: 1, maker: '' },
      ],
    );
    expect(cask.jointLeakShare()).toBe(0);
    // Two sprung staves.
    cask.recordAssembly(
      [line('stave', ASH, { count: 30, plural: 'staves', failed: 2 }), line('head', ASH, { count: 2, role: 'structural' })],
      cask.getJoints(),
    );
    expect(cask.jointLeakShare()).toBeCloseTo(0.8, 9);
    cask.slackenJoint('heading', 0.6);
    expect(cask.jointLeakShare()).toBeCloseTo(0.9, 9);
  });

  it('⭐ composes on the FAMILY — a tool with no bill is one piece (repair D4)', () => {
    const knife = makeStuff(() => new Tool());
    expect(MixinApi.isAssembled(knife)).toBe(true);
    expect(knife.isOnePiece()).toBe(true);
    expect(knife.getParts()).toEqual([]);
    expect(MixinApi.isAssembled(makeStuff(() => new Assembly()))).toBe(true);
  });
});

describe('⭐ a glue line needs FLAT faces — a cupped board under it never holds', () => {
  const glued = {
    key: 'glued',
    portability: 'hand',
    competence: null,
    reversible: 'never',
    strength: 0.7,
    structuralRecovery: 0,
    fastenerRecovery: 0,
    tightenable: false,
    needsFlat: true,
    failure: 'parted',
  };
  beforeEach(async () => {
    for (const r of [{ path: '/platform/joints/glued', data: glued }] as unknown as Array<{ path: string; data: Record<string, unknown> }>) rememberJoint(r.path, r.data);
    StuffApi.findByTemplatePath<Wood>(ASH)!.greenShrinkage = 0.1;
  });
  afterEach(() => vi.restoreAllMocks());

  function shield(boardOver: Partial<PartLine>): Assembly {
    const s = makeStuff(() => new Assembly());
    s.recordAssembly(
      [
        line('shield-board', ASH, { form: 'sawn', ...boardOver }),
        line('hide-face', IRON, { role: 'facing' }),
      ],
      [{ key: 'facing', method: '/platform/joints/glued', members: ['hide-face', 'shield-board'], tension: 1, maker: '' }],
    );
    return s;
  }

  it('⭐ glued over a cupped board, the facing is slack from the start — and says why', () => {
    const s = shield({ cupped: true });
    expect(s.slackJoints().map((j) => j.key)).toEqual(['facing']);
    expect(s.getMarkupLong(s)).toMatch(/facing has never held: the shield-board has cupped/);
  });

  it('⭐ no hand closes the gap — re-seating the joint finds the board still cupped', () => {
    const s = shield({ cupped: true });
    s.tightenJoint('facing', '');
    expect(s.slackJoints().map((j) => j.key)).toEqual(['facing']);
    s.restoreAll('');
    expect(s.slackJoints().map((j) => j.key)).toEqual(['facing']);
  });

  it('⭐ the remedy is a flat board fitted in its place', () => {
    const s = shield({ cupped: true });
    s.replaceMembers('shield-board', 1, { material: ASH, grade: 'fair', form: 'sawn', maker: '' });
    expect(s.slackJoints()).toEqual([]);
    expect(shield({}).slackJoints()).toEqual([]);
  });

  it('a pegged or wedged joint does not care whether its member cupped', () => {
    const t = makeStuff(() => new Tool());
    t.recordAssembly(
      [line('head', IRON), line('haft', ASH, { form: 'sawn', cupped: true })],
      [{ key: 'hafting', method: '/platform/joints/wedged', members: ['head', 'haft'], tension: 1, maker: '' }],
    );
    expect(t.slackJoints()).toEqual([]);
  });

  it('the look names the grain of each wooden part', () => {
    expect(shield({}).getMarkupLong(makeStuff(() => new Tool()))).toMatch(/sawn /);
  });

  it('a thing whose only line is an empty seat says what it wants, and no empty "made of"', () => {
    // Run 19: a thrown jug wanting its handle read "It is made of ."
    const s = shield({});
    s.recordAssembly([line('hide-face', IRON, { role: 'facing', failed: 1, empty: true })], []);
    const look = s.getMarkupLong(s);
    expect(look).toMatch(/It wants a hide-face\./);
    expect(look).not.toMatch(/made of\s*\./);
  });

  it('⭐ an EMPTY seat is wanted, not broken — and fitting it fills it (the ceramics drive)', () => {
    const s = shield({});
    s.recordAssembly(
      [
        line('shield-board', ASH, { form: 'sawn' }),
        line('hide-face', IRON, { role: 'facing', failed: 1, empty: true }),
      ],
      [{ key: 'facing', method: '/platform/joints/glued', members: ['hide-face', 'shield-board'], tension: 1, maker: '' }],
    );
    const look = s.getMarkupLong(s);
    expect(look).toMatch(/It wants a hide-face\./);
    expect(look).not.toMatch(/worn through|broken|hide-face is/);
    s.replaceMembers('hide-face', 1, { material: IRON, grade: 'fair', maker: '' });
    expect(s.getMarkupLong(s)).not.toMatch(/wants/);
  });
});

describe('AssembledMixin — the parts restore door (soak lane, 2026-12-06)', () => {
  it('setParts loads each line’s material and a fabric form before it stores the lines', async () => {
    // ⚠ There was no door: a restored assembly's parts read their material
    // cold, and every reader fell back silently (no "oak" on the look, the
    // whole item's material answering a blow, green wood that never warped).
    const cask = makeStuff(() => new Assembly());
    const cited = vi.spyOn(MaterialApi.materials(), 'ensureCitedIn').mockResolvedValue(undefined);
    vi.spyOn(MaterialApi.fabrics(), 'has').mockReturnValue(false);
    const fabric = vi.spyOn(MaterialApi.fabrics(), 'ensure').mockResolvedValue(undefined as never);
    const lines = [
      line('stave', '/nature/idea/material/oak'),
      line('cover', '/nature/idea/material/wool', { form: '/stuff/idea/fabric/felt' }),
    ];

    await cask.setParts(lines);

    expect(cited).toHaveBeenCalledWith(lines);
    expect(fabric).toHaveBeenCalledWith('/stuff/idea/fabric/felt');
    expect(fabric).toHaveBeenCalledTimes(1);
    expect(cask.getParts().map((l) => l.material)).toEqual([
      '/nature/idea/material/oak',
      '/nature/idea/material/wool',
    ]);
    vi.restoreAllMocks();
  });
});
