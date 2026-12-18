/**
 * ⭐ The commons roster (`morality-commons`, tropes W4): every trope and beat
 * row it ships parses through the real catalogues, and the readings it moved
 * off code keep their old sizes when driven through a real writer.
 */
import '../../../../test-bootstrap';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Idea } from '../../stuff/Idea';
import { AdvancementMixin } from '../../advancement/Advancement';
import { DispositionedMixin } from '../../trait/Dispositioned';
import { PersonaMixin } from '../../character/Persona';
import { Exercise } from '../../advancement/Exercise';
import { StuffApi } from '../../../api/stuff';
import { DocumentApi } from '../../../api/document';
import { NarrativeApi } from '../../../api/narrative';
import { ExecutionContextApi, FrameKind } from '../../../api/execution-context';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { TemplatePaths } from '../../paths';

/** A player: the `PrimaryAvatar` row, its own minted identity (D17). */
const ROW = TemplatePaths.primaryAvatar;

const ROSTER = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content/morality-commons/content');
const read = (dir: string): Array<{ path: string; data: Record<string, unknown> }> =>
  readdirSync(join(ROSTER, dir))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => ({
      path: `/morality/${dir}/${f.replace(/\.yaml$/, '')}`,
      data: YAML.parse(readFileSync(join(ROSTER, dir, f), 'utf8')) as Record<string, unknown>,
    }));

class Person extends PersonaMixin(DispositionedMixin(AdvancementMixin(Idea))) {
  static _mixinName = 'RosterTestPerson';
}

let store: Map<string, Record<string, unknown>>;
let ids = 0;
const rows = (col: string): Record<string, unknown>[] => [...store.values()].filter((d) => d.__col === col);

beforeEach(() => {
  store = new Map();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = `id-${ids++}`;
    store.set(id, { ...doc, _id: id, __col: col });
    return id;
  });
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, q: Record<string, unknown>) =>
    [...store.values()].filter((d) => d.__col === col && Object.entries(q).every(([k, v]) => d[k] === v)) as never,
  );
  vi.spyOn(pm, 'findById').mockImplementation(async (_col: string, id: string) => (store.get(id) ?? null) as never);
  spySaveMany(pm);
  const tropes = read('tropes');
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async (kind: string) =>
    kind !== 'trope' ? [] : tropes.map((t) => ({ getPath: () => t.path, getKind: () => 'trope', getData: () => t.data }))) as never);
  NarrativeApi.tropes().forget();
});

afterEach(() => {
  vi.restoreAllMocks();
  NarrativeApi.tropes().forget();
  StuffApi.clearAll();
});

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
};
async function asAct(id: string, who: unknown, fn: () => Promise<void>): Promise<void> {
  await ExecutionContextApi.runRoot(null, 'r', () =>
    ExecutionContextApi.run(null, who, 'executeCommand', {
      kind: FrameKind.Command,
      metadata: { causingCommandId: id, commandContext: { commandGiver: who } },
    }, fn),
  { acting: { boundary: 'test' } });
}

describe('the commons roster', () => {
  it('every trope row parses', () => {
    const tropes = read('tropes');
    expect(tropes.length).toBeGreaterThanOrEqual(18);
    for (const t of tropes) expect(() => NarrativeApi.tropes().parse(t.data, t.path)).not.toThrow();
  });

  it('every asserted beat row parses, and none redefines a detected beat', () => {
    const beats = read('beats');
    expect(beats.map((b) => b.data.key).sort()).toEqual(['confess', 'honor', 'slight']);
    for (const b of beats) expect(() => NarrativeApi.beats().parse(b.data, b.path)).not.toThrow();
  });

  it('*Seeing It Through* — a hard failure, then the same work finished: patience and diligence', async () => {
    const P = '/platform/agent/Avatar/wren';
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    const gather = Exercise.from('/trade/glass/thing/gather', { discipline: 'glasswork', difficulty: 'hard' })!;
    await asAct('cmd-fail', wren, () => wren.recordExercise(gather, { outcome: 'failure' }));
    await settle();
    await asAct('cmd-crack', wren, () => wren.recordExercise(gather, { outcome: 'success' }));
    await settle();
    const traits = rows('disposition_events').filter((r) => r.trope === 'seeing-it-through');
    expect(traits.map((t) => [t.disposition, t.valence])).toEqual([
      ['patience', 2],
      ['diligence', 2],
    ]);
  });

  it('*Walking Off the Job* — work walked away from costs patience and diligence', async () => {
    const P = '/platform/agent/Avatar/pip';
    const pip = makeStuffAtPath(() => new Person(), ROW, P);
    const draw = Exercise.from('/trade/medicine/operations/bleed', { discipline: 'nursing' })!;
    await asAct('cmd-go', pip, () => pip.recordExercise(draw, { outcome: 'failure', ending: 'abandoned' }));
    await settle();
    const traits = rows('disposition_events').filter((r) => r.trope === 'walking-off-the-job');
    expect(traits.map((t) => [t.disposition, t.valence])).toEqual([
      ['patience', -1],
      ['diligence', -1],
    ]);
  });
});
