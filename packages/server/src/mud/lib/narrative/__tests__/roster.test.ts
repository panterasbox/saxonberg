/**
 * ⭐ The commons roster (`morality-commons`, tropes W4): every trope and beat
 * row it ships parses through the real catalogues, and the readings it moved
 * off code keep their old sizes when driven through a real writer.
 */
import '../../../../test-bootstrap';
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { kindDocumentFiles } from '../../../../../scripts/pack-roots';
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
import { asModule, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { NarrativeLogic } from '../../../platform/idea/api/NarrativeLogic';
import type { BeatOccurrence, BeatParam } from '../Beat';
import { TemplatePaths } from '../../paths';
import { BeliefStoreMixin } from '../../belief/BeliefStore';
import type { NounPhrase } from '../../description/NounPhrase';

/** A player: the `PrimaryAvatar` row, its own minted identity (D17). */
const ROW = TemplatePaths.primaryAvatar;

const ROSTER = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content/morality-commons/content');
/** A shipped dir's documents, read as the installer finds them (`<act>/tropes/` too). */
const read = (dir: string): Array<{ path: string; data: Record<string, unknown> }> =>
  kindDocumentFiles(ROSTER)
    .filter((f) => f.dir === dir)
    .map((f) => ({ path: `/morality/${f.rel}`, data: YAML.parse(readFileSync(f.file, 'utf8')) as Record<string, unknown> }));

/** Each ending's digest, by key (the first seven are the ones the Standing Act pins). An edit that moves one is a new version. */
const VERSIONS: Readonly<Record<string, string>> = {
  'keeping-the-peace': 'fd8437d5e4f473db',
  'making-an-acquaintance': '2ece9b30d98205c6',
  'seeing-it-through': '7d0657850d3b1995',
  'tending-the-stranger': '1133340318f1edb5',
  'the-broken-promise': 'd3b1deb8f536ee29',
  'the-slight': '7ffc628c020ee341',
  'the-word-kept': '945d7cfbaa7da68d',
  'abandoning-ship': '2cd033c2626ca221',
  'answering-the-call': 'f1d270c1fdea9b0d',
  'breaking-bread': 'c1084f9951bfb3f8',
  'cleaning-up-after-someone-else': 'be60a554299aa6ef',
  'covering-for-someone': '2d59644c197d08b5',
  'didnt-wash-your-hands': '17784e0b28755f93',
  'didnt-wash-your-hands-on-the-job': 'ce8c58eaf6af4752',
  'fouling-someones-doorstep': 'f4005ca05b56066c',
  'just-doing-the-job': '11192fdb9f5268ad',
  'leaving-it-for-the-next-person': '7699d504feadf4a6',
  'letting-it-go': '6f837b70b9cd3e73',
  'murder-in-plain-sight': '76c5b57a480b176d',
  'pet-the-dog': '1a7c112eaea97880',
  'sparing-the-fallen': '72118c9c7c24a1d8',
  'the-bad-meal': '8f7d480dd9c7ee38',
  'the-careless-host': '6aa426e347cc97c3',
  'the-confession': 'ebd7cb0f4cb83ad6',
  'the-cooks-thanks': '3f838721a981da45',
  'the-courtesy': 'd6d8ca95e65789f5',
  'the-empty-chair': 'ba4c37c1d4c6dca9',
  'the-fair-fight': 'a1a61373f9a2b4b9',
  'the-gift': '045955cb95e12f09',
  'the-gift-blood': '15a42b0ce07965e4',
  'the-great-courtesy': '0c50737e1d389c36',
  'the-honored-custom': '4bdfc84db6ddd48a',
  'the-host': '037759c3d2274e3b',
  'the-small-courtesy': '26ad63a20c4ea537',
  'typhoid-mary': '8bd3f252939a2a53',
  'walking-off-the-job': 'f90acbd75121a177',
};

class Person extends PersonaMixin(DispositionedMixin(AdvancementMixin(Idea))) {
  static _mixinName = 'RosterTestPerson';
}

/** A person who remembers names — the belief layer's recognition face. */
class Knower extends BeliefStoreMixin(PersonaMixin(DispositionedMixin(AdvancementMixin(Idea)))) {
  static _mixinName = 'RosterTestKnower';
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
  for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 5));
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
    const all = tropes.map((t) => NarrativeApi.tropes().parse(t.data, t.path));
    expect([all.filter((t) => !t.manners).length, all.filter((t) => t.manners).length]).toEqual([19, 12]);
  });

  it('⭐⭐ every ending the game can see is the version it was: what the law adopted, and what it has not yet', () => {
    const digests = Object.fromEntries(read('tropes').flatMap((t) => NarrativeApi.tropes().parse(t.data, t.path).detected()).map((e) => [e.key, e.digest()]));
    expect(digests).toEqual(VERSIONS);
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

/**
 * ⭐⭐ The sanitation tropes (sanitation D22, requirements § The tropes it
 * plays): nine rows for seven tropes, each closing in one step on the beat
 * its seat raises, with the params the seat writes (`what`, `duty`, `staff`,
 * `accident`, `onShift`, `foul`) — and each told with the incident's own
 * words (`place`, `organism`), never a hard-coded noun. Driven through the
 * real matcher; the seats themselves are tested where they live (the dirt,
 * the hands, the illness, the shift).
 */
describe('the commons tropes (sanitation)', () => {
  const ANN = '/platform/agent/Avatar/ann';
  const BO = '/platform/agent/Avatar/bo';
  const BAR = '/test/idea/house';

  function occ(beat: string, roles: Record<string, string>, params: Record<string, BeatParam>): BeatOccurrence {
    return Object.freeze({
      beat,
      roles: Object.freeze(roles),
      params: Object.freeze(params),
      witnesses: Object.freeze([BO]),
      actId: `act-${ids++}`,
      causeId: null,
      at: 1,
      where: '/test/restroom',
      durable: false,
    });
  }

  async function raise(o: BeatOccurrence): Promise<void> {
    const logic = StuffApi.singletonSync('/platform/idea/api/narrative', () => new NarrativeLogic());
    await asModule('/api/narrative#NarrativeApi', () => logic.occurred([o]));
    await settle();
  }

  function people(): void {
    makeStuffAtPath(() => new Person(), ROW, ANN);
    makeStuffAtPath(() => new Person(), ROW, BO);
  }

  const traitsOf = (key: string): Array<[unknown, unknown, unknown]> =>
    rows('disposition_events')
      .filter((r) => r.trope === key)
      .map((r) => [r.subject ?? r.identityPath ?? r.who, r.disposition, r.valence]);
  const tagged = (r: Record<string, unknown>, key: string): boolean =>
    Array.isArray(r.tags) && (r.tags as unknown[]).includes(`trope:${key}`);
  const toldText = (key: string): string[] =>
    rows('chronicles')
      .filter((r) => tagged(r, key))
      .map((r) => String(r.text ?? ''));
  const fired = (key: string): boolean =>
    rows('disposition_events').some((r) => r.trope === key) || toldText(key).length > 0;
  /** The telling as a chronicle reads it: the cast here are unnamed (*something*), the incident's words filled in. */
  // A telling is a sentence: its first letter is raised after substitution.
  const rendered = (telling: string): string =>
    telling
      .replace('{{ place }}', 'the restroom')
      .replace('{{ organism }}', 'salmonella')
      .replace(/\{\{ \w+ \}\}/g, 'something')
      .replace(/^\w/, (c) => c.toUpperCase());

  it('⭐ *The Slight* is told in both chronicles, once for each other person', async () => {
    people();
    const slight = (): Promise<void> => raise(occ('slight', { speaker: ANN, listener: BO }, {}));
    await slight();
    await slight();
    expect(toldText('the-slight')).toEqual(['Something was unkind to something.', 'Something was unkind to something.']);
    expect(new Set(rows('chronicles').filter((r) => tagged(r, 'the-slight')).map((r) => r.owner))).toEqual(new Set([ANN, BO]));
  });

  it.each([
    [
      'leaving-it-for-the-next-person',
      occ('soil', { soiler: ANN, affected: BO }, { what: 'place', norm: 'clean', band: 'soiled', place: 'the restroom' }),
      [['diligence', -1], ['compassion', -1]],
      '{{ leaver }} left {{ place }} worse than they found it, and {{ next }} went in after them.',
    ],
    [
      'cleaning-up-after-someone-else',
      occ('tidy', { tidier: ANN, for: BO }, { accident: false, onShift: false, norm: 'clean', place: 'the restroom' }),
      [['generosity', 2]],
      "{{ cleaner }} cleaned up a mess in {{ place }} that wasn't theirs.",
    ],
    [
      'covering-for-someone',
      occ('tidy', { tidier: ANN, for: BO }, { accident: true, onShift: false, norm: 'clean', place: 'the restroom' }),
      [['compassion', 2]],
      '{{ helper }} helped {{ helped }} clean up after an accident.',
    ],
    [
      'just-doing-the-job',
      occ('tidy', { tidier: ANN, for: BAR }, { duty: 'shift', norm: 'clean', place: 'the restroom' }),
      [['diligence', 1]],
      '{{ keeper }} kept {{ place }} clean through their shift.',
    ],
    [
      'letting-it-go',
      occ('soil', { soiler: ANN, affected: BAR }, { duty: 'shift', norm: 'clean', band: 'filthy', place: 'the restroom' }),
      [['diligence', -2]],
      '{{ keeper }} let {{ place }} go on their shift.',
    ],
    [
      'didnt-wash-your-hands',
      occ('soil', { soiler: ANN, affected: BO }, { what: 'hands', staff: false, norm: 'marked', band: 'soiled', place: 'the restroom' }),
      [['diligence', -1]],
      '{{ person }} left {{ place }} without washing their hands, and {{ witness }} saw.',
    ],
    [
      'didnt-wash-your-hands-on-the-job',
      occ('soil', { soiler: ANN, affected: BO }, { what: 'hands', staff: true, norm: 'marked', band: 'soiled', place: 'the restroom' }),
      [['diligence', -2]],
      '{{ person }} left {{ place }} without washing their hands, and {{ witness }} saw.',
    ],
    [
      'typhoid-mary',
      occ('trace', { carrier: ANN, sick: BO }, { organism: 'salmonella' }),
      [['compassion', -2]],
      "The {{ organism }} that laid {{ sick }} low came from {{ carrier }}'s hands.",
    ],
    [
      'fouling-someones-doorstep',
      occ('harm', { harmer: ANN, harmed: BO }, { sessionId: 'foul:/home/bo:act', consented: false, foul: true }),
      [],
      "{{ fouler }} fouled {{ owner }}'s home.",
    ],
  ])('⭐ *%s* fires on its beat, and is told with the incident\'s words', async (key, o, traits, telling) => {
    people();
    await raise(o);
    expect(traitsOf(key).map(([, d, v]) => [d, v])).toEqual(traits);
    const told = toldText(key);
    expect(told.length).toBeGreaterThan(0);
    for (const text of told) expect(text).toBe(rendered(telling));
    // ⭐ Nothing in a row hard-codes the place or the organism (D22).
    expect(telling).not.toMatch(/restroom|salmonella/);
  });

  it('⭐ a player is characterized though the spine files them as `<row>#<key>` (D91)', async () => {
    const ann = makeStuffAtPath(() => new Person(), ROW, ANN);
    makeStuffAtPath(() => new Person(), ROW, BO);
    // A signed-in body's snapshot key makes its durable handle `<row>#<key>`.
    vi.spyOn(Person.prototype, 'getDurableHandle').mockReturnValue(`${ROW}#${ANN}`);
    expect(ann.getDurableHandle()).not.toBe(ANN);
    await raise(occ('soil', { soiler: ANN, affected: BO }, { what: 'place', norm: 'clean', band: 'soiled', place: 'the restroom' }));
    expect(traitsOf('leaving-it-for-the-next-person')).toHaveLength(2);
    expect(toldText('leaving-it-for-the-next-person')).toHaveLength(2);
  });

  it('*Typhoid Mary* and *Fouling* cost renown, the smallest step', async () => {
    people();
    await raise(occ('trace', { carrier: ANN, sick: BO }, { organism: 'salmonella' }));
    await raise(occ('harm', { harmer: ANN, harmed: BO }, { sessionId: 'foul:/home/bo:act', consented: false, foul: true }));
    const renown = rows('renown_events').filter((r) => r.subject === ANN);
    expect(renown.map((r) => (r.signal as { emote?: string }).emote)).toEqual(['frown', 'frown']);
  });

  it.each([
    // The job is not generosity: a keeper's own place, on shift.
    ['cleaning-up-after-someone-else', occ('tidy', { tidier: ANN, for: BO }, { accident: false, onShift: true, norm: 'clean', place: 'x' })],
    // A shift's end carries `duty`, never `what` — it is not a finding.
    ['leaving-it-for-the-next-person', occ('soil', { soiler: ANN, affected: BO }, { duty: 'shift', norm: 'clean', band: 'soiled', place: 'x' })],
    // …nor `onShift`/`accident`: a kept shift is not a kindness.
    ['cleaning-up-after-someone-else', occ('tidy', { tidier: ANN, for: BO }, { duty: 'shift', norm: 'clean', place: 'x' })],
    ['covering-for-someone', occ('tidy', { tidier: ANN, for: BO }, { accident: false, onShift: false, norm: 'clean', place: 'x' })],
    // A finding is not a shift.
    ['letting-it-go', occ('soil', { soiler: ANN, affected: BO }, { what: 'place', norm: 'clean', band: 'soiled', place: 'x' })],
    ['just-doing-the-job', occ('tidy', { tidier: ANN, for: BO }, { accident: false, onShift: false, norm: 'clean', place: 'x' })],
    // The plain hands row and the staff row never both fire.
    ['didnt-wash-your-hands', occ('soil', { soiler: ANN, affected: BO }, { what: 'hands', staff: true, norm: 'marked', band: 'soiled', place: 'x' })],
    ['didnt-wash-your-hands-on-the-job', occ('soil', { soiler: ANN, affected: BO }, { what: 'hands', staff: false, norm: 'marked', band: 'soiled', place: 'x' })],
    // A harm that is no fouling (a fight) is not one.
    ['fouling-someones-doorstep', occ('harm', { harmer: ANN, harmed: BO }, { sessionId: 'fight:1', consented: false })],
  ])('*%s* does not fire on a beat that is not its own', async (key, o) => {
    people();
    await raise(o);
    expect(fired(key)).toBe(false);
  });
});

/**
 * ⭐ The table's tropes: a little, and less each time; once
 * for each pair who had not met; and nothing is told anybody.
 */
describe('the tropes of the table', () => {
  const ANN = '/platform/agent/Avatar/ann';
  const BO = '/platform/agent/Avatar/bo';
  let regard: Array<[string, string, number]>;

  beforeEach(() => {
    regard = [];
    for (const id of [ANN, BO]) {
      const body = makeStuffAtPath(() => new Knower(), ROW, id);
      vi.spyOn(body, 'adjustRegard').mockImplementation((of, by) => void regard.push([id, of.getIdentityPath() ?? '', by]));
    }
  });

  async function raise(beat: string, roles: Record<string, string>, params: Record<string, BeatParam> = {}): Promise<void> {
    const logic = StuffApi.singletonSync('/platform/idea/api/narrative', () => new NarrativeLogic());
    const o: BeatOccurrence = Object.freeze({
      beat, roles, params, witnesses: [], actId: `act-${ids++}`, causeId: null, at: 1, where: null, durable: false,
    });
    await asModule('/api/narrative#NarrativeApi', () => logic.occurred([o]));
    await settle();
  }
  const traits = (key: string): unknown[] => rows('disposition_events').filter((r) => r.trope === key).map((r) => [r.disposition, r.valence]);

  it('*Breaking Bread*: two strangers, once', async () => {
    await raise('share-meal', { eater: ANN, companion: BO });
    expect(regard).toEqual([[ANN, BO, 3]]);
    expect(traits('breaking-bread')).toEqual([['warmth', 1]]);
    await raise('share-meal', { eater: ANN, companion: BO });
    expect(regard[1]![2]).toBeLessThan(0.05);
  });

  it('*The Host*: only somebody who could not have fed themselves', async () => {
    const roles = { provider: ANN, provided: BO };
    await raise('provide', roles, { kind: 'food', needy: false, sickened: false });
    expect(regard).toEqual([]);
    await raise('provide', roles, { kind: 'food', needy: true, sickened: false });
    await raise('provide', roles, { kind: 'food', needy: true, sickened: false });
    expect(regard).toEqual([[BO, ANN, 4], [BO, ANN, 2.4]]);
    expect(traits('the-host')).toEqual([['generosity', 1], ['generosity', 0.6]]);
  });

  it("*The Cook's Thanks*: the cook's, and less each time", async () => {
    await raise('finish-plate', { eater: ANN, cook: BO });
    await raise('finish-plate', { eater: ANN, cook: BO });
    expect(regard).toEqual([[BO, ANN, 2], [BO, ANN, 1.2]]);
  });

  it('*The Empty Chair*: whoever laid the place, and nobody else', async () => {
    await raise('leave-place', { host: ANN });
    await raise('leave-place', { host: ANN });
    expect(traits('the-empty-chair')).toEqual([['constancy', 1], ['constancy', 0.6]]);
    expect(regard).toEqual([]);
  });

  it('*The Bad Meal* is a person’s now, too', async () => {
    await raise('provide', { provider: ANN, provided: BO }, { kind: 'food', needy: false, sickened: true });
    expect(regard).toEqual([[BO, ANN, -25]]);
    expect(traits('the-bad-meal')).toEqual([]);
  });

  it('⭐ and nothing is told', () => {
    const keys = ['breaking-bread', 'the-bad-meal', 'the-cooks-thanks', 'the-empty-chair', 'the-host'];
    const endings = read('tropes').flatMap((t) => t.data.endings as Array<Record<string, unknown>>).filter((e) => keys.includes(String(e.key)));
    expect(endings.map((e) => e.key).sort()).toEqual(keys);
    for (const e of endings) expect(e.telling, String(e.key)).toBeUndefined();
  });
});

/**
 * ⭐⭐ A telling names only whom its chronicle's OWNER saw or knows
 * (sanitation, finalize audit — the earned-only disclosure): each owner's
 * own role reads them; another party reads the name the owner knows, else
 * the handle they were seen as, else *someone*. Never the true name to a
 * reader who never learned it.
 */
describe('a telling is lensed to the chronicle\'s owner', () => {
  const ANN = '/platform/agent/Avatar/ann';
  const BO = '/platform/agent/Avatar/bo';

  function occ(
    beat: string,
    roles: Record<string, string>,
    params: Record<string, BeatParam>,
    perceived: Record<string, string[]>,
  ): BeatOccurrence {
    return Object.freeze({
      beat,
      roles: Object.freeze(roles),
      params: Object.freeze(params),
      witnesses: Object.freeze([BO]),
      perceived: Object.freeze(perceived),
      actId: `act-${ids++}`,
      causeId: null,
      at: 1,
      where: '/test/restroom',
      durable: false,
    });
  }

  async function raise(o: BeatOccurrence): Promise<void> {
    const logic = StuffApi.singletonSync('/platform/idea/api/narrative', () => new NarrativeLogic());
    await asModule('/api/narrative#NarrativeApi', () => logic.occurred([o]));
    await settle();
  }

  /** Ann and Bo, each with a true name and a handle; `boKnowsAnn` gives Bo her name. */
  function people(boKnowsAnn = false): void {
    const ann = makeStuffAtPath(() => new Knower(), ROW, ANN);
    const bo = makeStuffAtPath(() => new Knower(), ROW, BO);
    for (const [body, name, handle] of [[ann, 'Ann', 'a tall woman'], [bo, 'Bo', 'a short man']] as const) {
      vi.spyOn(body, 'getPresentation').mockReturnValue(name);
      vi.spyOn(body, 'handlePhrase').mockReturnValue({ render: () => handle } as unknown as NounPhrase);
      vi.spyOn(body, 'knownNameOf').mockImplementation((id: string) =>
        boKnowsAnn && body === bo && id === ANN ? 'Ann' : null,
      );
    }
  }

  const chronicleOf = (owner: string, key: string): string[] =>
    rows('chronicles')
      .filter((r) => Array.isArray(r.tags) && (r.tags as unknown[]).includes(`trope:${key}`))
      .filter((r) => r.owner === owner)
      .map((r) => String(r.text ?? ''));

  const LEFT = { what: 'place', norm: 'clean', band: 'soiled', place: 'the restroom' };
  const HANDS = { what: 'hands', staff: false, norm: 'marked', band: 'soiled', place: 'the restroom' };

  it('*Leaving It*: the finder never saw the leaver — each reads the other as *someone*', async () => {
    people();
    await raise(occ('soil', { soiler: ANN, affected: BO }, LEFT, { [ANN]: [], [BO]: [] }));
    expect(chronicleOf(BO, 'leaving-it-for-the-next-person')).toContain(
      'Someone left the restroom worse than they found it, and Bo went in after them.',
    );
    expect(chronicleOf(ANN, 'leaving-it-for-the-next-person')).toContain(
      'Ann left the restroom worse than they found it, and someone went in after them.',
    );
  });

  it('*Leaving It*: a finder who knows the leaver reads her name', async () => {
    people(true);
    await raise(occ('soil', { soiler: ANN, affected: BO }, LEFT, { [ANN]: [], [BO]: [] }));
    expect(chronicleOf(BO, 'leaving-it-for-the-next-person')).toContain(
      'Ann left the restroom worse than they found it, and Bo went in after them.',
    );
  });

  it('*Didn\'t Wash*: a watcher the soiler did not perceive is *someone* to the soiler; the watcher saw her as she looked', async () => {
    people();
    await raise(occ('soil', { soiler: ANN, affected: BO }, HANDS, { [BO]: [ANN], [ANN]: [] }));
    expect(chronicleOf(ANN, 'didnt-wash-your-hands')).toContain(
      'Ann left the restroom without washing their hands, and someone saw.',
    );
    expect(chronicleOf(BO, 'didnt-wash-your-hands')).toContain(
      // ⭐ A sentence opening on a handle is raised (finalize D164).
      'A tall woman left the restroom without washing their hands, and Bo saw.',
    );
  });

  it('*Didn\'t Wash*: a watcher the soiler did see reads as she saw him', async () => {
    people();
    await raise(occ('soil', { soiler: ANN, affected: BO }, HANDS, { [BO]: [ANN], [ANN]: [BO] }));
    expect(chronicleOf(ANN, 'didnt-wash-your-hands')).toContain(
      'Ann left the restroom without washing their hands, and a short man saw.',
    );
  });

  it('*Typhoid Mary*: the sick read *someone\'s hands* unless they knew the cook', async () => {
    people();
    await raise(occ('trace', { carrier: ANN, sick: BO }, { organism: 'salmonella' }, {}));
    expect(chronicleOf(BO, 'typhoid-mary')).toContain("The salmonella that laid Bo low came from someone's hands.");
    expect(chronicleOf(ANN, 'typhoid-mary')).toContain("The salmonella that laid someone low came from Ann's hands.");
    StuffApi.clearAll();
    store.clear();
    people(true);
    await raise(occ('trace', { carrier: ANN, sick: BO }, { organism: 'salmonella' }, {}));
    expect(chronicleOf(BO, 'typhoid-mary')).toContain("The salmonella that laid Bo low came from Ann's hands.");
  });
});
