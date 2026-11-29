/**
 * ⭐⭐ The exercise record (tropes D9–D12): credit is named by the act's
 * DEFINITION, failure is credited with its outcome, the counterparty is on
 * the row, and work walked away from is recorded but never credited.
 */
import { Exercise } from '../Exercise';
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rememberDisciplines } from './discipline-fixtures';
import { Idea } from '../../stuff/Idea';
import { AdvancementMixin } from '../Advancement';
import { PersonaMixin } from '../../character/Persona';
import { StuffApi } from '../../../api/stuff';
import TranscriptEntry from '../TranscriptEntry';
import { Competence } from '../Competence';
import { PersistApi } from '../../../api/persist';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

class Worker extends AdvancementMixin(PersonaMixin(Idea)) {
  static _mixinName = 'ExerciseWorker';
}

let rows: Record<string, unknown>[] = [];

beforeEach(async () => {
  StuffApi.clearAll();
  await rememberDisciplines([{ key: 'glasswork', channel: 'skill', label: 'glasswork' }, { key: 'nursing', channel: 'skill', label: 'nursing' }]);
  rows = [];
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(TranscriptEntry.prototype, 'save').mockImplementation(async function (this: TranscriptEntry) {
    rows.push({ ...this } as never);
    return 'id' as never;
  });
  vi.spyOn(TranscriptEntry, 'find').mockImplementation(
    async (query: Record<string, unknown>) =>
      rows.filter((r) => Object.entries(query).every(([k, v]) => r[k] === v)) as never,
  );
});

afterEach(() => vi.restoreAllMocks());

const P = '/platform/agent/Avatar/wren';

describe('an exercise is named by its definition (tropes D9)', () => {
  it('a row that names a discipline yields an exercise at its authored difficulty and beat', async () => {
    const ex = Exercise.from('/trade/glass/thing/gather', {
      discipline: 'glasswork',
      difficulty: 'hard',
    });
    expect(ex?.definition).toBe('/trade/glass/thing/gather');
    expect(ex?.lines).toEqual([{ discipline: 'glasswork', difficulty: 'hard' }]);
    expect(ex?.beat).toBe('attempt');
    expect(Exercise.from('/x', { discipline: 'nursing', beat: 'aid' })?.beat).toBe('aid');
  });

  it('a row that names no discipline credits nothing — there is no default', async () => {
    expect(Exercise.from('/x', {})).toBeNull();
    expect(Exercise.from('/x', null)).toBeNull();
  });

  it('a discipline no row defines is refused, loudly', async () => {
    expect(() => Exercise.from('/x', { discipline: 'basketry' })).toThrow(/no Discipline row/);
  });
});

describe('recordExercise writes the definition, the outcome and the counterparty (D9–D11)', () => {
  it('a failure is credited with its outcome and names the definition', async () => {
    const wren = makeStuffAtPath(() => new Worker(), P, P);
    const ex = Exercise.from('/trade/glass/thing/gather', { discipline: 'glasswork', difficulty: 'hard' })!;
    await wren.recordExercise(ex, { outcome: 'failure' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      owner: P,
      discipline: 'glasswork',
      difficulty: 'hard',
      outcome: 'failure',
      definition: '/trade/glass/thing/gather',
      beat: 'attempt',
      ending: '',
    });
  });

  it('a measured difficulty overrides the default; the patient is on the row', async () => {
    const wren = makeStuffAtPath(() => new Worker(), P, P);
    const patient = makeStuffAtPath(() => new Worker(), '/platform/agent/Avatar/pip', '/platform/agent/Avatar/pip');
    const ex = Exercise.from('/trade/medicine/operations/set', { discipline: 'nursing', difficulty: 'hard', beat: 'aid' })!;
    await wren.recordExercise(ex, { outcome: 'success', difficulty: 'formidable', counterparty: patient });
    expect(rows[0]).toMatchObject({ difficulty: 'formidable', counterparty: '/platform/agent/Avatar/pip', beat: 'aid' });
  });
});

describe('work walked away from is recorded, never credited (D10)', () => {
  it('an abandoned row does not move the fold', () => {
    const base = [{ difficulty: 'standard' as const, outcome: 'success' as const, when: 1 }];
    const abandoned = Array.from({ length: 12 }, (_, i) => ({
      difficulty: 'trivial' as const,
      outcome: 'failure' as const,
      when: 2 + i,
      ending: 'abandoned',
    }));
    expect(Competence.bandOf([...base, ...abandoned])).toBe(Competence.bandOf(base));
  });
});
