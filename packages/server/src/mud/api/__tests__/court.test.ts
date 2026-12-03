/**
 * The court, W0 — the case and the record (court-plan § W0):
 *
 *   - `--propose` files a case in the act that holds (D4): the hold is a
 *     character-level hold, the proposal carries the level, the accused is
 *     told at once;
 *   - `file`: one case per entry; a mode, a delete, an eject and another
 *     account's entry refused (G1);
 *   - `enterCourt`: an account-level entry holds the door; a network one
 *     holds the addresses;
 *   - the judge's own act is classed as before, with no case;
 *   - the projection: *a player* to a non-party (G3), a private line hidden
 *     from them (G4);
 *   - the lapse, reconciled on read under the sanction clock (D6).
 *
 * ⚠ Paths are synthetic (`/test/**`): a kernel test must not name shipped
 * content (`lint:test-content`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { EmployedMixin } from '../../lib/employment/Employed';
import Organization from '../../platform/idea/Organization';
import { StuffApi } from '../stuff';
import { AppApi } from '../app';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { ExecutionContextApi } from '../execution-context';
import { ModerationApi, type ActDone, type LogRow } from '../moderation';
import { CourtApi, type CaseView, type DocketRow } from '../court';
import { RecordApi } from '../record';
import { MessageApi } from '../message';
import { ReactionApi } from '../reaction';
import { CommandApi } from '../command';
import { ConnectionApi } from '../connection';
import { PlayerApi } from '../player';
import { Mml } from '../mml';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import type Interactive from '../../platform/idea/Interactive';
import Login from '../../platform/idea/Login';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import type { Stuff } from '../../lib/stuff/Stuff';
import { ModeratedMixin } from '../../lib/moderation/Moderated';
import { VocalMixin } from '../../lib/message/Vocal';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { NamedMixin } from '../../lib/description/Named';
import type { User } from '../../lib/identity/User';
import type { MessageFrame } from '@saxonberg/types';

const REALM_ORG = '/test/idea/constabulary';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** A seat holder: employed, and a moderated body. */
class Person extends EmployedMixin(ModeratedMixin(Idea)) {
  static _mixinName = 'Person';
  public getUser(): User | undefined {
    return { _id: `seat-${this.stuffId}` } as unknown as User;
  }
  public getPlayerId(): string {
    return '';
  }
}

/** A player's body: moderated, named, and it keeps what it is told. */
class Body extends ModeratedMixin(VocalMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {
  public received: MessageFrame[] = [];
  public account = 'bea';
  public character = '1';
  public getUser(): User | undefined {
    return { _id: this.account } as unknown as User;
  }
  public getPlayerId(): string {
    return `${this.account}-${this.character}`;
  }
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

/* ─── an in-memory record with the query shapes the logic uses ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

function matches(doc: Doc, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    const got = doc[k];
    if (v && typeof v === 'object' && '$in' in (v as object)) return (v as { $in: unknown[] }).$in.includes(got);
    if (v && typeof v === 'object' && '$lt' in (v as object)) return typeof got === 'number' && got < (v as { $lt: number }).$lt;
    if (Array.isArray(got)) return got.includes(v);
    return got === v;
  });
}

function installStore(): void {
  store = new Map();
  ids = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    const id = doc._id ?? String(++ids);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr[idx] = { ...doc, _id: id };
    else arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number }) => {
      let rows = col(collection).filter((d) => matches(d, query));
      const sort = options?.sort;
      if (sort) {
        const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
        rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
      }
      const skip = options?.skip ?? 0;
      rows = rows.slice(skip, options?.limit !== undefined ? skip + options.limit : undefined);
      return rows.map((r) => ({ ...r }));
    },
  );
  const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the world ─── */

let founder: Person;
let constable: Person;
let bea: Body;
let cal: Body;
let ended: string[];

const GRANT = { acts: ['delete', 'mute', 'eject', 'ban'], levels: ['character', 'account', 'network'] };
const beaSubject = { key: 'account:bea', playerId: 'bea-1', name: 'Bea' };

const conduct = {
  getData: () => ({
    title: 'Test code',
    version: 'v0',
    status: 'test',
    applies: '',
    preamble: '',
    rules: [1, 2, 3].map((number) => ({ number, title: `Rule ${number}.`, text: '' })),
    notCovered: '',
    enforcement: '',
  }),
} as unknown as StoredDocument;

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

/** Call as the court's own logic does — the only caller `file`, `holdFacts` and `enterCourt` admit besides moderation. */
function asCourt<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  const court = makeStuff(() => new CourtLogic());
  return ExecutionContextApi.runRoot(court, 'test', fn, { acting: { actor } });
}

/** Ask the door as the sign-in screen does, for account `userId`. */
function door(userId: string, playerId: string | null): Promise<Refusal | null> {
  const interactive = { getUser: () => ({ _id: userId }) } as unknown as Interactive;
  const login = makeStuff(() => new Login(interactive));
  return ExecutionContextApi.runRoot(login, 'test', () => login.entryRefusal(playerId), { acting: { system: 'test' } });
}

/** What a body was told, as the (mocked) rows word it. */
const heard = (b: Body): string => Mml.flatten(b.received.map((f) => String(f.body ?? '')).join(' ')).replace(/&quot;/g, '"');

beforeEach(async () => {
  installStore();
  const org = makeStuffAtPath(() => new Organization(), REALM_ORG);
  org.appointingAuthority = { kind: 'office', office: 'high-constable' };
  org.positions = [
    { key: 'high-constable', label: 'holding the realm', noun: 'High Constable', wageRate: 0, exOfficio: true, moderates: GRANT as never },
    { key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, reportsTo: 'high-constable', moderates: GRANT as never },
  ];
  founder = makeStuffAtPath(() => new Person(), '/test/agent/founder');
  constable = makeStuffAtPath(() => new Person(), '/test/agent/constable');
  (constable as unknown as { employments: unknown[] }).employments = [
    { organizationPath: REALM_ORG, positionKey: 'constable', status: 'off-shift', hiredAt: 0 },
  ];
  bea = makeStuffAtPath(() => new Body(), '/test/agent/bea-body');
  bea.setName('Bea');
  cal = makeStuffAtPath(() => new Body(), '/test/agent/cal-body');
  cal.account = 'cal';
  cal.setName('Cal');
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === 'moderation.realmOrganization' ? REALM_ORG : undefined) as never);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s, key) => s === founder && key === 'high-constable');
  vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (s) => s === founder);
  vi.spyOn(DocumentApi, 'read').mockImplementation(async () => conduct);
  vi.spyOn(PlayerApi, 'avatarsOfUser').mockImplementation(((id: string) => (id === 'bea' ? [bea] : id === 'cal' ? [cal] : [])) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) =>
    id === bea.getPlayerId() ? bea : id === cal.getPlayerId() ? cal : undefined) as never);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => ({
    line: Mml.text(`[${code} ${JSON.stringify(facts)}]`),
    topic: 'system',
  })) as never);
  ended = [];
  vi.spyOn(ConnectionApi, 'endSessions').mockImplementation(async (userId: string) => {
    ended.push(userId);
    return 1;
  });
  await ModerationApi.setClockOffsetForTest(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** The constable mutes Bea at the realm for three days and asks the court for thirty. */
async function muteWithProposal(extra: Record<string, unknown> = {}): Promise<ActDone> {
  return (await as(constable, () =>
    ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '3d', rule: 1, propose: '30d', ...extra }),
  )) as ActDone;
}

describe('--propose — the case filed in the act that holds (D4)', () => {
  it('⭐ the hold is recorded and a case is filed; the seat is told the case, and the accused at once', async () => {
    const done = await muteWithProposal();
    expect(done.ok).toBe(true);
    expect(done.class).toBe('hold');
    expect(done.case).toEqual({ number: 1, proposed: '30 days' });
    const cases = col('court_cases');
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({
      n: 1,
      court: '/compact',
      matter: 'moderation',
      entry: done.entry,
      respondentKey: 'account:bea',
      respondentPlayerId: 'bea-1',
      handle: 'Bea',
      moderator: col('moderation_events')[0]!.actorPlayerId,
      rule: 1,
      proposal: { span: 30 * DAY, level: null },
      filedBy: 'moderator',
      state: 'filed',
      toldFiled: true,
    });
    expect(heard(bea)).toContain('court-notice-filed');
    expect(heard(bea)).toContain('"proposed":"30 days"');
    expect(heard(bea)).toContain('"what":"muted in the realm"');
  });

  it('⭐ D4: --account rides the proposal — the hold is the character\'s, and a non-judge is not refused a sentence', async () => {
    const done = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', level: 'account', duration: '3d', propose: 'permanent' }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.class).toBe('hold');
    expect(done.node).toBe('realm');
    const row = col('moderation_events').find((r) => r.n === done.entry)!;
    expect(row.level).toBe('character');
    expect(col('court_cases')[0]!.proposal).toEqual({ span: 'permanent', level: 'account' });
    expect(done.case?.proposed).toBe('permanent');
    // Nothing wide is confirmed first: the evidence asks no yes.
    const shown = await as(constable, () =>
      ModerationApi.evidence({ act: 'ban', subject: beaSubject, node: 'realm', level: 'account', duration: '3d', propose: 'permanent' }),
    );
    expect(shown).not.toBeInstanceOf(Refusal);
    expect((shown as { confirm?: boolean }).confirm).toBe(false);
  });

  it('refused with --everyone, on an eject, and for a length that is not one — nothing recorded', async () => {
    const everyone = await as(constable, () => ModerationApi.act({ act: 'emote-only', everyone: true, node: 'realm', propose: '30d' }));
    expect((everyone as Refusal).reason).toBe('moderation-flags-conflict');
    const eject = await as(constable, () => ModerationApi.act({ act: 'eject', subject: beaSubject, node: 'realm', propose: '30d' }));
    expect((eject as Refusal).reason).toBe('moderation-flags-conflict');
    const bad = await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', propose: 'soon' }));
    expect((bad as Refusal).reason).toBe('moderation-bad-duration');
    expect(col('moderation_events')).toHaveLength(0);
    expect(col('court_cases')).toHaveLength(0);
  });

  it('⭐ the judge\'s own long act is still a sentence entered directly — no case', async () => {
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: 'permanent' }),
    )) as ActDone;
    expect(done.class).toBe('sentence');
    expect(done.case).toBeUndefined();
    expect(col('court_cases')).toHaveLength(0);
    const refused = await as(constable, () => ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: 'permanent' }));
    expect((refused as Refusal).reason).toBe('moderation-needs-judge');
  });
});

describe('file — one case per entry; only a hold in force (G1)', () => {
  it('⭐ filing an entry that has a case answers that case', async () => {
    const done = await muteWithProposal();
    const again = await asCourt(bea, () => CourtApi.file(done.entry, null, 'accused'));
    expect(again).toEqual({ case: 1, proposed: '30 days' });
    expect(col('court_cases')).toHaveLength(1);
  });

  it('a mode, a delete and an eject are no hold; another account\'s entry is not the accused\'s', async () => {
    const mode = (await as(constable, () => ModerationApi.act({ act: 'emote-only', everyone: true, node: 'realm' }))) as ActDone;
    const eject = (await as(constable, () => ModerationApi.act({ act: 'eject', subject: beaSubject, node: 'realm' }))) as ActDone;
    const report = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm' }))) as ActDone;
    for (const entry of [mode.entry, eject.entry]) {
      const refused = await asCourt(constable, () => CourtApi.file(entry, { span: DAY, level: null }, 'moderator'));
      expect((refused as Refusal).reason, `entry ${entry}`).toBe('court-not-your-hold');
    }
    const notCals = await asCourt(cal, () => CourtApi.file(report.entry, null, 'accused'));
    expect((notCals as Refusal).reason).toBe('court-not-your-hold');
    const beas = await asCourt(bea, () => CourtApi.file(report.entry, null, 'accused'));
    expect(beas).toEqual({ case: 1, proposed: null });
    expect(col('court_cases')[0]).toMatchObject({ filedBy: 'accused', proposal: null, toldFiled: false });
  });

  it('⛔ nobody but moderation and the court may file', async () => {
    const done = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm' }))) as ActDone;
    await expect(as(bea, async () => CourtApi.file(done.entry, null, 'accused'))).rejects.toThrow(/denied/);
    await expect(as(founder, async () => ModerationApi.holdFacts(done.entry))).rejects.toThrow(/denied/);
  });
});

describe('enterCourt — the court\'s entry on the record (D2)', () => {
  it('⭐ an account-level sentence entered by the court holds the door, for every character', async () => {
    const done = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', level: 'account', duration: '1d', propose: '30d' }),
    )) as ActDone;
    expect(await door('bea', null)).toBeNull();
    const entered = await asCourt(founder, () =>
      ModerationApi.enterCourt(done.entry, {
        case: 1,
        court: '/compact',
        outcome: 'pleaded',
        by: null,
        change: { class: 'sentence', level: 'account', until: done.until! - DAY + 30 * DAY },
      }),
    );
    expect(entered.class).toBe('sentence');
    expect((await door('bea', null))?.reason).toBe('moderation-banned');
    expect((await door('bea', 'bea-2'))?.reason).toBe('moderation-banned');
    const row = col('moderation_events').find((r) => r.n === entered.entry)!;
    expect(row).toMatchObject({ kind: 'court', refers: done.entry, seat: { court: '/compact' }, court: { case: 1, outcome: 'pleaded' } });
    expect(ended).toContain('bea');
  });

  it('⭐ a network-level entry holds the account\'s addresses', async () => {
    const atBoundary = <T,>(fn: () => T): T => {
      class Backend {}
      return ExecutionContextApi.runRoot(Backend, 'test', fn, { acting: { system: 'auth' } });
    };
    await atBoundary(() => ModerationApi.noteAddress('bea', 'signup', '203.0.113.9'));
    const done = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', level: 'network', duration: '1d', propose: '30d' }),
    )) as ActDone;
    expect(col('account_addresses').filter((r) => r.kind === 'ban')).toHaveLength(0);
    await asCourt(founder, () =>
      ModerationApi.enterCourt(done.entry, { case: 1, court: '/compact', outcome: 'upheld', by: null, change: { class: 'sentence', level: 'network' } }),
    );
    expect(col('account_addresses').filter((r) => r.kind === 'ban').map((r) => [r.address, r.entry])).toEqual([['203.0.113.9', done.entry]]);
    expect((await atBoundary(() => ModerationApi.signupRefusal('203.0.113.9')))?.reason).toBe('moderation-signup-refused');
  });
});

describe('the projection — who is named, which lines are shown (G3, G4)', () => {
  beforeEach(() => {
    vi.spyOn(MessageApi, 'isCommunicative').mockImplementation((t: string) => t.startsWith('speech.'));
    const help = ['channel:Help'];
    vi.spyOn(RecordApi, 'recent').mockResolvedValue([
      { id: 'a', seq: 1, at: 1, topic: 'speech.channel', tags: help, body: '[Help] Bea: before', commandId: 'cmd-1' },
      { id: 'b', seq: 2, at: 2, topic: 'speech.channel', tags: [...help, MessageApi.Tags.Privacy.Private], body: '[Help] Bea: <b>quietly</b>', commandId: 'cmd-2' },
      { id: 'c', seq: 3, at: 3, topic: 'speech.channel', tags: help, body: '[Help] Bea: the line', commandId: 'cmd-r' },
    ] as never);
    for (const commandId of ['cmd-1', 'cmd-2', 'cmd-r']) ReactionApi.noteReactableAct({ commandId, subject: bea, scope: 'channel:help-id' });
  });

  async function byLine(): Promise<ActDone> {
    return (await as(constable, () =>
      ModerationApi.act({ act: 'mute', line: { commandId: 'cmd-r' }, node: 'realm', duration: '3d', rule: 1, propose: '30d' }),
    )) as ActDone;
  }

  it('⭐ the act\'s cited lines are copied onto the case at filing', async () => {
    await byLine();
    expect((col('court_cases')[0]!.evidence as Array<{ body: string }>).map((e) => e.body)).toEqual([
      '[Help] Bea: before',
      '[Help] Bea: <b>quietly</b>',
      '[Help] Bea: the line',
    ]);
  });

  it('⭐ a non-party reads *a player* and never a private line; the accused, the moderator and the jury pool read the name', async () => {
    await byLine();
    const third = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(third.who).toBe('a player');
    expect(third.evidence).toEqual([
      { kind: 'public', line: '[Help] Bea: before' },
      { kind: 'private' },
      { kind: 'public', line: '[Help] Bea: the line' },
    ]);
    expect(JSON.stringify(third)).not.toContain('quietly');
    const own = (await as(bea, () => CourtApi.caseOf('1'))) as CaseView;
    expect(own.who).toBe('Bea');
    expect(own.evidence[1]).toEqual({ kind: 'public', line: '[Help] Bea: quietly' });
    expect(((await as(constable, () => CourtApi.caseOf('1'))) as CaseView).who).toBe('Bea');
    const jury = (await as(founder, () => CourtApi.caseOf('1'))) as CaseView;
    expect(jury.who).toBe('Bea');
    expect(jury.evidence[1]).toEqual({ kind: 'public', line: '[Help] Bea: quietly' });
    const docket = (await as(cal, () => CourtApi.docket())) as DocketRow[];
    expect(docket).toEqual([
      { case: 1, who: 'a player', what: 'muted in the realm', rule: 'rule 1', proposed: '30 days', state: 'filed', ends: expect.stringMatching(/^(3 days|72 hours)$/) },
    ]);
  });

  it('an act by name cites no line; an unknown case is refused', async () => {
    await muteWithProposal();
    const view = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(view.evidence).toEqual([]);
    expect(view).toMatchObject({ seat: 'a constable', state: 'filed', proposed: '30 days' });
    for (const typed of ['9', 'seven']) {
      const refused = await as(cal, () => CourtApi.caseOf(typed));
      expect((refused as Refusal).reason).toBe('no-such-name');
    }
  });
});

describe('the lapse — reconciled on read (D6)', () => {
  it('⭐ a case whose hold ends undecided lapses at the next read: off the docket, on the record, both told once', async () => {
    const done = await muteWithProposal();
    const moderatorBody = makeStuffAtPath(() => new Body(), '/test/agent/constable-body');
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation(((id: string) =>
      id === col('moderation_events')[0]!.actorPlayerId ? moderatorBody : id === bea.getPlayerId() ? bea : undefined) as never);
    expect(await as(cal, () => CourtApi.docket())).toHaveLength(1);
    await ModerationApi.setClockOffsetForTest(3 * DAY + MIN);
    expect(await as(cal, () => CourtApi.docket())).toEqual([]);
    const row = col('court_cases')[0]!;
    expect(row).toMatchObject({ state: 'lapsed', closedAt: done.until, toldOutcome: true, toldModerator: ['lapse'] });
    const courtRows = col('moderation_events').filter((r) => r.kind === 'court');
    expect(courtRows).toHaveLength(1);
    expect(courtRows[0]).toMatchObject({ refers: done.entry, court: { case: 1, outcome: 'lapsed' }, change: null });
    expect(heard(bea)).toContain('court-notice-lapsed');
    expect(heard(moderatorBody)).toContain('court-notice-lapsed');
    // A second read lapses nothing twice.
    await as(cal, () => CourtApi.docket());
    expect(col('moderation_events').filter((r) => r.kind === 'court')).toHaveLength(1);
    // The case reads lapsed; the public log reads the lapse, by seat — never Bea.
    expect(((await as(cal, () => CourtApi.caseOf('1'))) as CaseView).state).toBe('lapsed');
    const log: LogRow[] = await ModerationApi.history('public');
    const line = log.find((r) => r.act === 'court');
    expect(line?.line).toBe('case 1 · rule 1 · a constable · lapsed');
    expect(JSON.stringify(log)).not.toMatch(/Bea|bea/);
  });
});
