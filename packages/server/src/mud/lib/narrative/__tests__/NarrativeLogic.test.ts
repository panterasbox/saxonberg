/**
 * ⭐⭐⭐ The trope matcher (tropes D13–D19), driven through a REAL writer and
 * the real gate — a transcript row written by `recordExercise` — with
 * fixture trope documents and a fake store. Covers: a one-step trope fires
 * and writes a trait row citing trope and act; a two-step trope completes
 * from rows written before the matcher was stood up fresh (a restart); a
 * `never` step blocks; repetition diminishes; with no tropes, nothing.
 */
import '../../../../test-bootstrap';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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
import { StandingApi } from '../../../api/standing';
import ModerationEvent from '../../moderation/ModerationEvent';
import { SingletonMixin } from '../../stuff/Singleton';
import { TemplatePaths } from '../../paths';

class Person extends PersonaMixin(DispositionedMixin(AdvancementMixin(Idea))) {
  static _mixinName = 'NarrativeTestPerson';
}

/** A Cast-shaped body: the one instance IS its row (`SingletonMixin`). */
class OnePerson extends SingletonMixin(PersonaMixin(DispositionedMixin(AdvancementMixin(Idea)))) {
  static _mixinName = 'NarrativeTestOnePerson';
}

let store: Map<string, Record<string, unknown>>;
let ids = 0;
let tropeDocs: Array<{ path: string; data: Record<string, unknown> }> = [];

const rows = (collection: string): Record<string, unknown>[] =>
  [...store.values()].filter((d) => d.__col === collection);

beforeEach(() => {
  store = new Map();
  tropeDocs = [];
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const id = (doc._id as string | undefined) ?? `id-${ids++}`;
    store.set(id, { ...doc, _id: id, __col: col });
    return id;
  });
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    [...store.values()].filter(
      (d) => d.__col === col && Object.entries(query).every(([k, v]) => d[k] === v),
    ) as never,
  );
  vi.spyOn(pm, 'findById').mockImplementation(async (_col: string, id: string) => (store.get(id) ?? null) as never);
  spySaveMany(pm);
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async (kind: string) =>
    kind !== 'trope'
      ? []
      : tropeDocs.map((t) => ({ getPath: () => t.path, getKind: () => 'trope', getData: () => t.data }))) as never);
  NarrativeApi.tropes().forget();
});

afterEach(() => {
  vi.restoreAllMocks();
  NarrativeApi.tropes().forget();
  StuffApi.clearAll();
});

const P = '/platform/agent/Avatar/wren';
/**
 * A player is cloned from the `PrimaryAvatar` row with its own identity
 * minted (D17) — the lineage and the name are two stamps, and the trope
 * matcher writes only to a body whose name is its alone (species F1).
 */
const ROW = TemplatePaths.primaryAvatar;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 5));
};

/** One a pack ships, with the one ending under test. */
function trope(key: string, data: Record<string, unknown>, path = `/morality/tropes/${key}`): void {
  tropeDocs.push({ path, data: ofOne({ key, ...data }) });
}
const ofOne = (ending: Record<string, unknown>): Record<string, unknown> => ({ name: String(ending.title ?? ending.key), manners: true, endings: [ending] });

const GATHER = Exercise.from('/trade/glass/thing/gather', { discipline: 'glasswork', difficulty: 'hard' })!;

/** `fn` as one act — a command with id `id`, given by `who`. */
async function asAct(id: string, who: unknown, fn: () => Promise<void>): Promise<void> {
  await ExecutionContextApi.runRoot(null, 'r', () =>
    ExecutionContextApi.run(null, who, 'executeCommand', {
      kind: FrameKind.Command,
      metadata: { causingCommandId: id, commandContext: { commandGiver: who } },
    }, fn),
  { acting: { boundary: 'test' } });
}

const SEEING_IT_THROUGH = {
  title: 'Seeing It Through',
  cast: { worker: { is: 'person' } },
  plot: [
    { beat: 'attempt', roles: { worker: 'worker' }, where: { difficulty: 'hard+', outcome: 'failure' } },
    { beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'success+' }, same: ['definition'], within: 2592000 },
  ],
  writes: [
    { to: 'worker', trait: 'patience', valence: 2 },
    { to: 'worker', trait: 'diligence', valence: 2 },
  ],
  telling: { text: '{{ worker }} failed at a piece of work, and went back to it until it came right.' },
  repeat: { window: 2592000, falloff: 0.5 },
};

describe('the trope matcher (tropes D13–D19)', () => {
  it('a one-step trope fires on the row just written and writes a trait row citing trope and act', async () => {
    trope('walking-off-the-job', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { ending: 'abandoned' } }],
      writes: [{ to: 'worker', trait: 'patience', valence: -1 }],
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await asAct('cmd-walk', wren, () => wren.recordExercise(GATHER, { outcome: 'failure', ending: 'abandoned' }));
    await settle();
    const traits = rows('disposition_events');
    expect(traits).toHaveLength(1);
    expect(traits[0]).toMatchObject({ owner: P, disposition: 'patience', valence: -1, trope: 'walking-off-the-job', actId: 'cmd-walk' });
  });

  it('a two-step trope completes from rows written before the matcher was stood up fresh (a restart)', async () => {
    trope('seeing-it-through', SEEING_IT_THROUGH);
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await asAct('cmd-fail', wren, () => wren.recordExercise(GATHER, { outcome: 'failure' }));
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
    // The restart: the dictionary is read again; the ledger is all that remains.
    NarrativeApi.tropes().forget();
    await asAct('cmd-crack', wren, () => wren.recordExercise(GATHER, { outcome: 'success' }));
    await settle();
    const traits = rows('disposition_events');
    expect(traits.map((t) => [t.disposition, t.valence, t.trope, t.actId])).toEqual([
      ['patience', 2, 'seeing-it-through', 'cmd-crack'],
      ['diligence', 2, 'seeing-it-through', 'cmd-crack'],
    ]);
    // The telling is kept in the chronicle — words, never a number.
    const told = rows('chronicles').filter((c) => (c.tags as string[] | undefined)?.includes('trope:seeing-it-through'));
    expect(told).toHaveLength(1);
    expect(String(told[0]!.text)).toMatch(/went back to it until it came right/);
    expect(String(told[0]!.text)).not.toMatch(/\d/);
  });

  it('⭐ a Cast singleton gets the write — the one instance IS its row (species F1)', async () => {
    trope('walking-off-the-job', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { ending: 'abandoned' } }],
      writes: [{ to: 'worker', trait: 'patience', valence: -1 }],
    });
    const DAVE = '/test/agent/dave';
    const dave = makeStuffAtPath(() => new OnePerson(), DAVE);
    await asAct('cmd-walk', dave, () => dave.recordExercise(GATHER, { outcome: 'failure', ending: 'abandoned' }));
    await settle();
    expect(rows('disposition_events').map((t) => [t.owner, t.disposition])).toEqual([[DAVE, 'patience']]);
  });

  it('⭐⭐ a generic copy of a row is skipped — its evidence would pool across every copy (species F1)', async () => {
    trope('walking-off-the-job', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { ending: 'abandoned' } }],
      writes: [{ to: 'worker', trait: 'patience', valence: -1 }],
    });
    // An Extra: a clone of its row with no identity of its own — the
    // name it answers to is the row every other copy answers to as well.
    const porter = makeStuffAtPath(() => new Person(), '/test/agent/porter');
    expect(porter.getDurableHandle()).toBeNull();
    await asAct('cmd-walk', porter, () => porter.recordExercise(GATHER, { outcome: 'failure', ending: 'abandoned' }));
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
  });

  it('a success with no earlier failure of the same work does not close it', async () => {
    trope('seeing-it-through', SEEING_IT_THROUGH);
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    const other = Exercise.from('/trade/glass/thing/other', { discipline: 'glasswork', difficulty: 'hard' })!;
    await asAct('cmd-fail', wren, () => wren.recordExercise(other, { outcome: 'failure' }));
    await asAct('cmd-crack', wren, () => wren.recordExercise(GATHER, { outcome: 'success' }));
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
  });

  it('a `never` step blocks', async () => {
    trope('clean-hands', {
      cast: { worker: {} },
      plot: [
        { beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'failure' }, same: ['definition'], never: true },
        { beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'success' } },
      ],
      writes: [{ to: 'worker', trait: 'boldness', valence: 1 }],
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await asAct('cmd-fail', wren, () => wren.recordExercise(GATHER, { outcome: 'failure' }));
    await asAct('cmd-ok', wren, () => wren.recordExercise(GATHER, { outcome: 'success' }));
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
  });

  it('repetition diminishes by the trope\'s own past rows', async () => {
    trope('practice', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'success' } }],
      writes: [{ to: 'worker', trait: 'diligence', valence: 4 }],
      repeat: { window: 2592000, falloff: 0.5 },
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    for (const id of ['a', 'b', 'c']) {
      await asAct(`cmd-${id}`, wren, () => wren.recordExercise(GATHER, { outcome: 'success' }));
      await settle();
    }
    expect(rows('disposition_events').map((t) => t.valence)).toEqual([4, 2, 1]);
  });

  it('⭐ beats arriving together are read one at a time: repetition and `once` still hold', async () => {
    // The drive's step 12: five pets in a second were told twice, each read
    // seeing "not told yet" before the other wrote.
    trope('practice', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'success' } }],
      writes: [{ to: 'worker', trait: 'diligence', valence: 4 }],
      telling: { text: '{{ worker }} kept at it.', keep: 'once' },
      repeat: { window: 2592000, falloff: 0.5 },
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await Promise.all(
      ['a', 'b', 'c'].map((id) => asAct(`cmd-${id}`, wren, () => wren.recordExercise(GATHER, { outcome: 'success' }))),
    );
    await settle();
    expect(rows('disposition_events').map((t) => t.valence)).toEqual([4, 2, 1]);
    expect(rows('chronicles').filter((c) => (c.tags as string[] | undefined)?.includes('trope:practice'))).toHaveLength(1);
  });

  it('⭐ a telling is a sentence: its first letter is raised after the cast is substituted (finalize D164)', async () => {
    // A party seen but not known reads as a lowercase handle (*a tall
    // woman*), so a telling that opens on a role or a word in lower case
    // must be raised as it is rendered — the first letter only.
    trope('practice', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { outcome: 'success' } }],
      writes: [{ to: 'worker', trait: 'diligence', valence: 4 }],
      telling: { text: '{{ worker }} kept at it, and {{ worker }} knew it.', keep: 'once' },
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    // The owner's own role reads its presentation; here a handle's form.
    vi.spyOn(Person.prototype, 'getPresentation').mockReturnValue('a tall woman' as never);
    await asAct('cmd-a', wren, () => wren.recordExercise(GATHER, { outcome: 'success' }));
    await settle();
    const told = rows('chronicles').filter((c) => (c.tags as string[] | undefined)?.includes('trope:practice'));
    expect(told).toHaveLength(1);
    expect(String(told[0]!.text)).toBe('A tall woman kept at it, and a tall woman knew it.');
  });

  it('⛔ one somebody saved in their own home, or in a studio, characterizes nobody and is paid by nobody', async () => {
    const walked = {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { ending: 'abandoned' } }],
      writes: [{ to: 'worker', trait: 'patience', valence: 100 }],
      telling: { text: '{{ worker }} is a hero.' },
    };
    const paid = vi.spyOn(StandingApi, 'tropeMatched').mockResolvedValue(1);
    trope('the-word-kept', walked, '/home/wren/tropes/the-word-kept');
    trope('the-slight', walked, '/studio/guild/tropes/the-slight');
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    const walk = (id: string): Promise<void> => asAct(id, wren, () => wren.recordExercise(GATHER, { outcome: 'failure', ending: 'abandoned' }));
    await walk('cmd-home');
    await settle();
    expect([rows('disposition_events'), rows('chronicles'), paid.mock.calls]).toEqual([[], [], []]);
    // The same reading, where the community writes: it fires, once.
    trope('walking-off-the-job', walked);
    NarrativeApi.tropes().forget();
    await walk('cmd-shipped');
    await settle();
    expect(rows('disposition_events').map((r) => r.trope)).toEqual(['walking-off-the-job']);
    expect(paid.mock.calls.map(([m]) => m.key)).toEqual(['walking-off-the-job']);
  });

  it('with no tropes installed, nothing characterizes anyone', async () => {
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await asAct('cmd-x', wren, () => wren.recordExercise(GATHER, { outcome: 'failure', ending: 'abandoned' }));
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
    expect(rows('chronicles')).toHaveLength(0);
  });

  it('a trope that looks back at a beat no ledger keeps is refused at install (D14)', () => {
    expect(() =>
      NarrativeApi.tropes().parse(
        ofOne({
          key: 'x',
          cast: { a: {}, b: {} },
          plot: [
            { beat: 'tell', roles: { teller: 'a', told: 'b' } },
            { beat: 'give', roles: { giver: 'a', receiver: 'b' } },
          ],
          writes: [],
        }),
        '/morality/tropes/x',
      ),
    ).toThrow(/not durable/);
  });

  it('⭐ a row that is not in its ledger characterizes nobody — the stored copy is the truth', async () => {
    trope('walking-off-the-job', {
      cast: { worker: {} },
      plot: [{ beat: 'attempt', roles: { worker: 'worker' }, where: { ending: 'abandoned' } }],
      writes: [{ to: 'worker', trait: 'patience', valence: -1 }],
    });
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    const { default: TranscriptEntry } = await import('../../advancement/TranscriptEntry');
    const forged = new TranscriptEntry();
    Object.assign(forged, { _id: 'never-saved', owner: P, kind: 'deed', beat: 'attempt', ending: 'abandoned', definition: '/x' });
    void wren;
    await NarrativeApi.recorded(forged);
    await settle();
    expect(rows('disposition_events')).toHaveLength(0);
  });

  it('a non-durable beat is refused from anywhere but its seats', async () => {
    await expect(
      Promise.resolve().then(() =>
        NarrativeApi.occurred({
          beat: 'tell', roles: { teller: 'a', told: 'b' }, params: {}, witnesses: [],
          actId: '', causeId: null, at: 0, where: null, durable: false,
        }),
      ),
    ).rejects.toThrow(/denied/);
  });

  it('⭐ the moderation record is a beat source (standing D16): a resolution closes Keeping the Peace and hands the match to the law', async () => {
    trope('keeping-the-peace', {
      title: 'Keeping the Peace',
      cast: { resolver: { is: 'person' } },
      plot: [{ beat: 'resolve', roles: { resolver: 'resolver' } }],
    });
    const paid = vi.spyOn(StandingApi, 'tropeMatched').mockResolvedValue(1);
    makeStuffAtPath(() => new Person(), P, P);
    const row = new ModerationEvent();
    Object.assign(row, {
      n: 9,
      kind: 'resolve',
      refers: 4,
      resolution: 'dismiss',
      subjectKey: 'account:someone',
      node: 'channel:help',
      seat: { organization: '/test/post/idea/post', position: 'moderator', label: 'the Post' },
      actorPlayerId: 'wren',
      actId: 'cmd-resolve',
      gameAt: 500,
    });
    // The beat names the resolver alone — never the subject, never the reporter.
    expect(row.occurrences()).toEqual([
      expect.objectContaining({
        beat: 'resolve',
        roles: { resolver: P },
        params: { entry: 9, seat: '/test/post/idea/post', node: 'channel:help' },
        actId: 'cmd-resolve',
        at: 500,
      }),
    ]);
    await row.save();
    await settle();
    expect(paid).toHaveBeenCalledTimes(1);
    expect(paid.mock.calls[0]![0]).toMatchObject({
      key: 'keeping-the-peace',
      beat: 'resolve',
      binding: { resolver: P },
      factor: 1,
      actId: 'cmd-resolve',
    });
    expect(paid.mock.calls[0]![0].digest).toMatch(/^[0-9a-f]{16}$/);
    // An automod entry, a report and a flag are no beat.
    const automod = Object.assign(new ModerationEvent(), { kind: 'resolve', refers: 4, seat: { automod: 'flood' }, actorPlayerId: 'wren' });
    const report = Object.assign(new ModerationEvent(), { kind: 'report', seat: null, actorPlayerId: 'wren' });
    const unanswered = Object.assign(new ModerationEvent(), { kind: 'act', refers: null, actorPlayerId: 'wren', seat: { organization: '/compact/executive/organization/constabulary', position: 'constable', label: 'x' } });
    expect([...automod.occurrences(), ...report.occurrences(), ...unanswered.occurrences()]).toEqual([]);
  });

  it('⭐ an ending\'s digest is its version: cast, plot and repetition move it; its writes and telling do not', () => {
    const parse = (data: Record<string, unknown>) => NarrativeApi.tropes().parse(ofOne({ key: 'k', ...data }), '/morality/tropes/k').detected()[0]!;
    const base = parse(SEEING_IT_THROUGH);
    expect(parse({ ...SEEING_IT_THROUGH, writes: [{ to: 'worker', trait: 'patience', valence: 5 }] }).digest()).toBe(base.digest());
    expect(parse({ ...SEEING_IT_THROUGH, telling: { text: 'Another telling.' } }).digest()).toBe(base.digest());
    expect(parse({ ...SEEING_IT_THROUGH, repeat: { window: 2592000, falloff: 0.7 } }).digest()).not.toBe(base.digest());
    expect(parse({ ...SEEING_IT_THROUGH, cast: { worker: {} } }).digest()).not.toBe(base.digest());
  });

  it('the trait door admits only the matcher', async () => {
    const wren = makeStuffAtPath(() => new Person(), ROW, P);
    await expect(
      Promise.resolve().then(() =>
        wren.imprintFromTrope({ disposition: 'patience', valence: 9, trope: 'x', actId: 'a', counterparty: '' }),
      ),
    ).rejects.toThrow(/denied/);
  });
});
