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
 * W2 — plead, contest, decide; the jury; the notices; the appeal retires:
 *
 *   - every refusal of the three acts;
 *   - a plea enters the proposal, with no poll and no hearing;
 *   - uphold, lift and vary through the fold (D2, D3), the jury's poll
 *     closed and its totals recorded as advice;
 *   - a no-show decided on the record; `--entry` files and contests (D5);
 *   - the told-once marks: online at once, offline at entry, at the door;
 *
 * W4 — the overlay (D11): Court Day is the contested cases only, read with
 * nobody acting, null when none is; a contest, a verdict and a lapse of a
 * contested case poke the feed; every verdict reaches the ticker by its row
 * — *a player* when nobody contested (G3).
 *
 * W3 — the public log: outcomes and reversal rates (D12):
 *
 *   - every outcome is a court row in the public log, by seat — the case
 *     number and the outcome on the row, never the accused;
 *   - each seat's rate: every case on its acts taken to court, the lifted
 *     and varied ones reversed or changed; read with nobody acting.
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
import { VoteApi, type PollRow } from '../vote';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';
import { RecordApi } from '../record';
import { MessageApi } from '../message';
import { ReactionApi } from '../reaction';
import { CommandApi } from '../command';
import { ConnectionApi } from '../connection';
import { PlayerApi } from '../player';
import { StreamApi } from '../stream';
import { MixinApi } from '../mixin';
import { Mml } from '../mml';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { PersistApi } from '../persist';
import { Document } from '../../lib/persistence/Document';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import type Interactive from '../../platform/idea/Interactive';
import Login from '../../platform/idea/Login';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import { StandingLogic } from '../../platform/idea/api/StandingLogic';
import { StandingApi } from '../standing';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import { EventApi } from '../event';
import { Events, type CourtVerdictEvent } from '../../lib/events';
import { Stuff } from '../../lib/stuff/Stuff';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import { CitizenMixin } from '../../lib/governance/Citizen';
import { VocalMixin } from '../../lib/message/Vocal';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { NamedMixin } from '../../lib/description/Named';
import type { User } from '../../lib/identity/User';
import type { MessageFrame } from '@saxonberg/types';
import ReasonCatalogue from '../../platform/idea/catalogue/ReasonCatalogue';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

const REALM_ORG = '/test/idea/constabulary';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** A seat holder: employed, and a moderated body. */
class Person extends EmployedMixin(CitizenMixin(Idea)) {
  static _mixinName = 'Person';
  public getUser(): User | undefined {
    return { _id: `seat-${this.stuffId}` } as unknown as User;
  }
  public getPlayerId(): string {
    return '';
  }
}

/** A player's body: moderated, named, and it keeps what it is told. */
class Body extends CitizenMixin(VocalMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {
  public received: MessageFrame[] = [];
  public account = 'bea';
  public character = '1';
  public getUser(): User | undefined {
    return { _id: this.account } as unknown as User;
  }
  public getPlayerId(): string {
    return `${this.account}-${this.character}`;
  }
  /** Signed in now: somebody is on this body's line. */
  public isConnected(): boolean {
    return online.includes(this);
  }
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

/* ─── an in-memory record with the query shapes the logic uses ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;

/**
 * ⭐ paths W7: a case and a vote are KEPT documents — a case under its court
 * (`<court>/cases/<n>`), a jury under its case (`<case>/jury`). The suite
 * reads them as rows: each one's data beside its path, lowest case first.
 */
let kept: KeptFake;
function keptOf(kind: 'case' | 'vote'): Doc[] {
  return [...kept.docs]
    .filter(([, d]) => d.kind === kind)
    .map(([path, d]) => ({ path, ...d.data }) as Doc)
    .sort((a, b) => Number(a.n) - Number(b.n) || String(a.path).localeCompare(String(b.path)));
}

function col(name: string): Doc[] {
  if (name === 'court_cases') return keptOf('case');
  if (name === 'votes') return keptOf('vote');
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
  const deleteMany = vi.fn(async (collection: string, filter: Record<string, unknown>) => {
    const arr = col(collection);
    const keep = arr.filter((d) => !matches(d, filter));
    store.set(collection, keep);
    return arr.length - keep.length;
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, deleteMany, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the world ─── */

let founder: Person;
let constable: Person;
let bea: Body;
let cal: Body;
let ended: string[];
let online: Stuff[];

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
  kept = installKeptFake();
  // A jury's ballots are secret and changeable: their slips are keyed digests (privacy-holes D9).
  vi.stubEnv('SESSION_SECRET', 'court-test-secret');
  PersistApi._resetEncryptionKeyForTest();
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
  // Signed in now: a notice is told at once only to a body someone is reading.
  online = [bea, cal];
  vi.spyOn(PlayerApi, 'connectedAvatars').mockImplementation((() => online) as never);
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
  vi.unstubAllEnvs();
  PersistApi._resetEncryptionKeyForTest();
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
      // ⭐ paths W7: kept under the court, numbered there, one case per entry by its card.
      path: expect.stringMatching(/\/cases\/1$/),
      filedOn: `moderation:${done.entry}`,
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
    // ⭐ paths W7: a case's readers are its own — private, the accused allowed:
    // a stranger's `cat` of the path is refused (proved on the wire, drive 26).
    expect(kept.readers.get(String(cases[0]!.path))).toEqual({ mode: 'private', allow: '/platform/agent/Avatar/bea-1' });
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
    // ⭐ G3 reaches the evidence: the cited line's speaker reads *a player* too.
    expect(third.evidence).toEqual([
      { kind: 'public', line: '[Help] a player: before' },
      { kind: 'private' },
      { kind: 'public', line: '[Help] a player: the line' },
    ]);
    expect(JSON.stringify(third)).not.toContain('quietly');
    expect(JSON.stringify(third)).not.toContain('Bea');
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
      expect((refused as Refusal).reason).toBe('court-no-such-case');
      expect((refused as Refusal).facts).toEqual({ case: typed });
    }
  });
});

describe('the projection — the finalize audit (G3, G4)', () => {
  beforeEach(() => {
    vi.spyOn(MessageApi, 'isCommunicative').mockImplementation((t: string) => t.startsWith('speech.'));
  });

  it('⭐ the accused\'s --entry contest cuts no evidence — only a moderator\'s filing does', async () => {
    vi.spyOn(RecordApi, 'recent').mockResolvedValue([
      { id: 'a', seq: 1, at: 1, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Bea: the line', commandId: 'cmd-r' },
    ] as never);
    ReactionApi.noteReactableAct({ commandId: 'cmd-r', subject: bea, scope: 'channel:help-id' });
    const hold = (await as(constable, () =>
      ModerationApi.act({ act: 'mute', line: { commandId: 'cmd-r' }, node: 'realm', duration: '3d', rule: 1 }),
    )) as ActDone;
    expect(await as(bea, () => CourtApi.contest({ words: 'it was a quote', entry: hold.entry }))).toEqual({ case: 1, entry: hold.entry });
    expect(col('court_cases')[0]!.evidence).toEqual([]);
  });

  it('⭐ the name is masked at a line\'s start and end, whatever letters it is spelled in', async () => {
    bea.setName('Zoë');
    vi.spyOn(RecordApi, 'recent').mockResolvedValue([
      { id: 'a', seq: 1, at: 1, topic: 'speech.channel', tags: ['channel:Help'], body: 'Zoë: before', commandId: 'cmd-1' },
      { id: 'b', seq: 2, at: 2, topic: 'speech.channel', tags: ['channel:Help'], body: 'ask Zoë', commandId: 'cmd-r' },
    ] as never);
    for (const commandId of ['cmd-1', 'cmd-r']) ReactionApi.noteReactableAct({ commandId, subject: bea, scope: 'channel:help-id' });
    await as(constable, () => ModerationApi.act({ act: 'mute', line: { commandId: 'cmd-r' }, node: 'realm', duration: '3d', rule: 1, propose: '30d' }));
    expect(col('court_cases')[0]!.handle).toBe('Zoë');
    const third = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(third.evidence).toEqual([
      { kind: 'public', line: 'a player: before' },
      { kind: 'public', line: 'ask a player' },
    ]);
  });
});

describe('the lapse — reconciled on read (D6)', () => {
  it('⭐ a case whose hold ends undecided lapses at the next read: off the docket, on the record, both told once', async () => {
    const done = await muteWithProposal();
    const moderatorBody = makeStuffAtPath(() => new Body(), '/test/agent/constable-body');
    online.push(moderatorBody);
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

describe('what a resolution earns — the record says when it is final (standing D14)', () => {
  /** Ask as the standing ledger does — `finalityOf`'s one caller. */
  const finality = (entries: number[]) =>
    ExecutionContextApi.runRoot(makeStuff(() => new StandingLogic()), 'test', () => ModerationApi.finalityOf(entries), {
      acting: { system: 'test' },
    });
  const howStood = (entries: number[]) =>
    ExecutionContextApi.runRoot(makeStuff(() => new StandingLogic()), 'test', () => ModerationApi.howStoodOf(entries), {
      acting: { system: 'test' },
    });

  it('⭐ an act answering a report reports it resolved: a hold pledged, an eject final; the court settles the hold', async () => {
    const fact = vi.spyOn(StandingApi, 'fact').mockResolvedValue(1);
    const settled = vi.spyOn(StandingApi, 'settled').mockResolvedValue();
    // The two reports the acts answer (someone else filed them — a resolver's own report pays nothing).
    for (const n of [90, 91]) col('moderation_events').push({ _id: `report-${n}`, n, kind: 'report', node: 'realm', actorPlayerId: 'reporter-1' });
    const held = (await as(constable, () =>
      ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '3d', rule: 1, propose: '30d', refers: 90 }),
    )) as ActDone;
    const out = (await as(constable, () => ModerationApi.act({ act: 'eject', subject: beaSubject, node: 'realm', refers: 91 }))) as ActDone;
    await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '1d' }));
    expect(fact.mock.calls.map(([f]) => f)).toEqual([
      { kind: 'report-resolved', subject: constable.getIdentityPath(), act: `moderation:${held.entry}`, seat: REALM_ORG, final: false },
      { kind: 'report-resolved', subject: constable.getIdentityPath(), act: `moderation:${out.entry}`, seat: REALM_ORG, final: true },
    ]);
    await asCourt(founder, () => ModerationApi.enterCourt(held.entry, { case: 1, court: '/compact', outcome: 'lifted', by: null, change: { lift: true } }));
    expect(settled).toHaveBeenCalledWith(`moderation:${held.entry}`, 'lifted', undefined);
  });

  it('⭐ the five outcomes: no hold, a hold in force, a hold ended, a case closed, a lift', async () => {
    const out = (await as(constable, () => ModerationApi.act({ act: 'eject', subject: beaSubject, node: 'realm' }))) as ActDone;
    const plain = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: { key: 'account:cal', playerId: 'cal-1', name: 'Cal' }, node: 'realm', duration: '1d' }))) as ActDone;
    const pleaded = await muteWithProposal();
    const lifted = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '3d' }))) as ActDone;
    expect(await finality([out.entry, plain.entry, pleaded.entry, lifted.entry, 999])).toEqual({
      [out.entry]: 'stands',
      [plain.entry]: 'pending',
      [pleaded.entry]: 'pending',
      [lifted.entry]: 'pending',
      999: 'pending',
    });
    await asCourt(founder, () => ModerationApi.enterCourt(pleaded.entry, { case: 1, court: '/compact', outcome: 'pleaded', by: null, change: { class: 'sentence' } }));
    await as(constable, () => ModerationApi.amend(lifted.entry, { lift: true }));
    expect(await finality([pleaded.entry, lifted.entry, plain.entry])).toEqual({
      [pleaded.entry]: 'stands',
      [lifted.entry]: 'lifted',
      [plain.entry]: 'pending',
    });
    // The hold ends unchallenged: it stands, with nobody having read anything.
    await ModerationApi.setClockOffsetForTest(DAY + MIN);
    expect((await finality([plain.entry]))[plain.entry]).toBe('stands');
    // How each stood — the receipt's split (standing W9): the same read, by kind.
    expect(await howStood([out.entry, plain.entry, pleaded.entry, lifted.entry, 999])).toEqual({
      [out.entry]: 'at-once',
      [plain.entry]: 'unchallenged',
      [pleaded.entry]: 'pleaded',
      [lifted.entry]: 'lifted',
      999: 'pending',
    });
  });

  it('⛔ only the standing ledger asks', async () => {
    await expect(as(constable, async () => ModerationApi.finalityOf([1]))).rejects.toThrow(/denied/);
    await expect(as(constable, async () => ModerationApi.howStoodOf([1]))).rejects.toThrow(/denied/);
  });
});

/* ─────────────────────────── W2 ─────────────────────────── */

describe('W2 — plead, contest, decide (D2, D3, D5)', () => {
  let juror: Body;
  let modBody: Body;

  beforeEach(() => {
    juror = makeStuffAtPath(() => new Body(), '/test/agent/juror-body');
    juror.account = 'founder';
    juror.setName('Founder');
    modBody = makeStuffAtPath(() => new Body(), '/test/agent/constable-body');
    modBody.account = 'iffy';
    vi.mocked(CompactApi.inJuryPool).mockImplementation(async (s) => s === founder || s === juror);
    online = [juror, bea, cal, modBody];
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation(((id: string) =>
      id === '/test/agent/constable' ? modBody : id === bea.getPlayerId() ? bea : id === cal.getPlayerId() ? cal : id === juror.getPlayerId() ? juror : undefined) as never);
  });

  const caseRow = (n = 1): Doc => col('court_cases').find((c) => c.n === n)!;
  const actRow = (entry: number): Doc => col('moderation_events').find((r) => r.n === entry)!;
  const courtRows = (): Doc[] => col('moderation_events').filter((r) => r.kind === 'court');

  it('⭐ a contest: the statement on the record, the accused named, the jury\'s poll open with tallies hidden, the moderator and the jury told at once', async () => {
    await muteWithProposal();
    const answer = await as(bea, () => CourtApi.contest({ words: '1 I was quoting the bill back at him.' }));
    expect(answer).toEqual({ case: 1, entry: null });
    // ⭐ paths D8: the jury is a vote kept UNDER the case — its path on the case, poll 1 there.
    expect(caseRow()).toMatchObject({ state: 'contested', statement: 'I was quoting the bill back at him.', poll: `${String(caseRow().path)}/jury`, toldModerator: ['contest'] });
    expect(caseRow().toldJury).toEqual(['/test/agent/juror-body']);
    expect(heard(modBody)).toContain('court-notice-contested');
    expect(heard(modBody)).toContain('"who":"Bea"');
    expect(heard(juror)).toContain('court-notice-jury');
    const polls = (await as(cal, () => VoteApi.list())) as PollRow[];
    expect(polls).toEqual([expect.objectContaining({ poll: 1, owner: 'case 1 at the court', in: 'cases/1', question: 'Case 1 — uphold, lift, or vary?', jury: true, case: 1, tally: null })]);
    const third = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(third).toMatchObject({ who: 'Bea', state: 'contested', statement: 'I was quoting the bill back at him.', poll: 1, pollIn: 'cases/1', advice: null });
    expect(((await as(cal, () => CourtApi.docket())) as DocketRow[])[0]!.who).toBe('Bea');
  });

  it('the contest\'s refusals: no statement, not yours, twice, no such case', async () => {
    await muteWithProposal();
    expect(((await as(bea, () => CourtApi.contest({ words: '1' }))) as Refusal).reason).toBe('court-needs-statement');
    expect(((await as(cal, () => CourtApi.contest({ words: '1 not me' }))) as Refusal).reason).toBe('court-not-yours');
    expect(((await as(bea, () => CourtApi.contest({ words: '9 why' }))) as Refusal).facts).toEqual({ case: '9' });
    await as(bea, () => CourtApi.contest({ words: '1 because' }));
    const twice = (await as(bea, () => CourtApi.contest({ words: '1 again' }))) as Refusal;
    expect([twice.reason, twice.facts]).toEqual(['court-already-contested', { case: 1 }]);
    expect(((await as(bea, () => CourtApi.plead('1'))) as Refusal).reason).toBe('court-already-contested');
    expect(col('votes')).toHaveLength(1);
  });

  it('⭐ a plea enters the proposal (D3: from when the act was recorded), with no poll; the moderator is told', async () => {
    const done = await muteWithProposal();
    expect(((await as(cal, () => CourtApi.plead('1'))) as Refusal).reason).toBe('court-not-yours');
    const plea = await as(bea, () => CourtApi.plead('1'));
    expect(plea).toEqual({ case: 1, sentence: 'muted in the realm for 30 days' });
    expect(caseRow()).toMatchObject({ state: 'pleaded', poll: null, toldModerator: ['plea'], toldOutcome: true });
    expect(col('votes')).toHaveLength(0);
    const at = actRow(done.entry).at as number;
    expect(courtRows()[0]).toMatchObject({ refers: done.entry, court: { case: 1, outcome: 'pleaded' }, change: { until: at + 30 * DAY, class: 'sentence' } });
    expect(heard(modBody)).toContain('court-notice-pleaded');
    const view = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(view).toMatchObject({ who: 'a player', state: 'pleaded', sentence: '30 days', statement: null });
    const again = (await as(bea, () => CourtApi.plead('1'))) as Refusal;
    expect([again.reason, again.facts.state, again.facts.sentence]).toEqual(['court-already-decided', 'pleaded', 'muted in the realm for 30 days']);
  });

  it('⭐ vary: only the jury pool; the sentence counts from the act; the poll closes and its totals are the advice; both told', async () => {
    const done = await muteWithProposal();
    await as(bea, () => CourtApi.contest({ words: '1 a quote' }));
    expect(((await as(bea, () => CourtApi.decide('1', 'uphold'))) as Refusal).reason).toBe('court-only-jury');
    // One ballot for *lift* (the poll's own tests cover who may vote).
    col('ballots').push({ vote: String(caseRow().poll), voter: 'account:cal', answer: 2 });
    expect(((await as(juror, () => CourtApi.decide('1', 'vary'))) as Refusal).reason).toBe('court-vary-needs-duration');
    expect(((await as(juror, () => CourtApi.decide('1', 'vary', 'soon'))) as Refusal).reason).toBe('court-vary-needs-duration');
    expect(((await as(juror, () => CourtApi.decide('1', 'pardon'))) as Refusal).reason).toBe('court-verdict-word');
    const verdict = await as(juror, () => CourtApi.decide('1', 'vary', '7d'));
    expect(verdict).toEqual({ case: 1, verdict: 'varied to 7 days', advice: 'uphold 0 · lift 1 · vary 0' });
    const at = actRow(done.entry).at as number;
    expect(courtRows()[0]).toMatchObject({ court: { case: 1, outcome: 'varied' }, change: { until: at + 7 * DAY, class: 'sentence' } });
    expect(caseRow()).toMatchObject({ state: 'decided', verdict: { outcome: 'varied', span: 7 * DAY, by: '/test/agent/juror-body', advice: 'uphold 0 · lift 1 · vary 0' }, toldOutcome: true });
    expect(caseRow().toldModerator).toEqual(['contest', 'verdict']);
    expect(heard(bea)).toContain('"whose":"your","what":"mute in the realm","verdict":"varied to 7 days"');
    expect(heard(modBody)).toContain('"whose":"the"');
    expect((await as(cal, () => VoteApi.one('1', 'cases/1'))) as PollRow).toMatchObject({ state: 'closed', tally: 'uphold 0 · lift 1 · vary 0' });
    const view = (await as(cal, () => CourtApi.caseOf('1'))) as CaseView;
    expect(view).toMatchObject({ state: 'decided', verdict: 'varied to 7 days', advice: 'uphold 0 · lift 1 · vary 0' });
    const twice = (await as(juror, () => CourtApi.decide('1', 'uphold'))) as Refusal;
    expect([twice.reason, twice.facts.verdict]).toEqual(['court-already-decided', 'varied to 7 days']);
  });

  it('⭐ --entry files and contests a plain hold (D5); lift ends it now', async () => {
    const hold = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: '1d', rule: 2 }),
    )) as ActDone;
    expect(((await as(cal, () => CourtApi.contest({ words: 'not mine', entry: hold.entry }))) as Refusal).reason).toBe('court-not-your-hold');
    const contested = await as(bea, () => CourtApi.contest({ words: 'that was my brother', entry: hold.entry }));
    expect(contested).toEqual({ case: 1, entry: hold.entry });
    expect(caseRow()).toMatchObject({ filedBy: 'accused', proposal: null, state: 'contested', statement: 'that was my brother' });
    // D5: the same entry again names its case.
    const again = (await as(bea, () => CourtApi.contest({ words: 'again', entry: hold.entry }))) as Refusal;
    expect([again.reason, again.facts]).toEqual(['court-already-contested', { case: 1 }]);
    expect(await as(juror, () => CourtApi.decide('1', 'lift'))).toEqual({ case: 1, verdict: 'lifted', advice: 'uphold 0 · lift 0 · vary 0' });
    expect(courtRows()[0]).toMatchObject({ change: { lift: true } });
    const facts = await asCourt(bea, () => ModerationApi.holdFacts(hold.entry));
    expect((facts as { inForce: boolean }).inForce).toBe(false);
  });

  it("⭐ finalize #2: a hold is filed only at the Compact's court — a court of one's own hears none; nobody decides their own case", async () => {
    const courtDoc = (path: string, name: string): StoredDocument =>
      ({ getPath: () => path, getKind: () => 'court', getData: () => ({ name }) }) as unknown as StoredDocument;
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async (kind: string) =>
      kind === 'court' ? [courtDoc('/compact/court', "the Compact's court"), courtDoc('/home/bea/court', "Bea's court")] : []);
    const hold = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: '1d', rule: 2 }),
    )) as ActDone;
    const own = (await as(bea, () => CourtApi.contest({ words: 'my own court says no', entry: hold.entry, in: '/home/bea/court' }))) as Refusal;
    expect([own.reason, own.facts]).toEqual(['court-hears-no-holds', { court: "Bea's court" }]);
    expect(col('court_cases')).toHaveLength(0);
    // At the Compact's court it files; the accused, in the jury pool, may not decide it.
    expect(await as(bea, () => CourtApi.contest({ words: 'that was my brother', entry: hold.entry }))).toEqual({ case: 1, entry: hold.entry });
    vi.mocked(CompactApi.inJuryPool).mockImplementation(async (who) => who === bea || who === juror);
    const self = (await as(bea, () => CourtApi.decide('1', 'lift'))) as Refusal;
    expect([self.reason, self.facts]).toEqual(['court-own-case', { case: 1 }]);
    expect(caseRow()).toMatchObject({ state: 'contested' });
    expect(await as(juror, () => CourtApi.decide('1', 'lift'))).toMatchObject({ case: 1, verdict: 'lifted' });
  });

  it('⭐ uphold a plain hold keeps its end and makes it a sentence; a no-show is decided on the record', async () => {
    const hold = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '2d' }))) as ActDone;
    await as(bea, () => CourtApi.contest({ words: 'no', entry: hold.entry }));
    expect((await as(juror, () => CourtApi.decide('1', 'uphold'))) as { verdict: string }).toMatchObject({ verdict: 'upheld at 2 days' });
    expect(courtRows()[0]).toMatchObject({ change: { class: 'sentence' } });
    const facts = (await asCourt(bea, () => ModerationApi.holdFacts(hold.entry))) as { class: string; until: number };
    expect(facts).toMatchObject({ class: 'sentence', until: hold.until });
    // Case 2: filed, never contested — decided on the record, with no jury.
    await muteWithProposal();
    expect(await as(juror, () => CourtApi.decide('2', 'uphold'))).toEqual({ case: 2, verdict: 'upheld at 30 days', advice: null });
  });

  /* ─── the finalize audit ─── */

  it('⭐ the verdict is final: a seat cannot amend an entry before the court, nor one it decided or a plea settled', async () => {
    const amend = (entry: number, change: Parameters<typeof ModerationApi.amend>[1]): Promise<unknown> =>
      as(constable, () => ModerationApi.amend(entry, change));
    const amends = (): number => col('moderation_events').filter((r) => r.kind === 'amend').length;
    // Filed: before the court.
    const filed = await muteWithProposal();
    for (const change of [{ lift: true as const }, { extend: '1d' }, { span: '1d' }, { rule: 2 }]) {
      const refused = (await amend(filed.entry, change)) as Refusal;
      expect([refused.reason, refused.facts]).toEqual(['court-before-the-court', { entry: filed.entry, case: 1 }]);
    }
    // Contested: still before the court.
    await as(bea, () => CourtApi.contest({ words: '1 a quote' }));
    expect(((await amend(filed.entry, { lift: true })) as Refusal).reason).toBe('court-before-the-court');
    // Decided: final, in the court's own words.
    await as(juror, () => CourtApi.decide('1', 'vary', '7d'));
    const decided = (await amend(filed.entry, { extend: '1d' })) as Refusal;
    expect([decided.reason, decided.facts.state, decided.facts.verdict]).toEqual(['court-already-decided', 'decided', 'varied to 7 days']);
    // Pleaded: final too.
    const pleaded = await muteWithProposal();
    await as(bea, () => CourtApi.plead('2'));
    const plea = (await amend(pleaded.entry, { lift: true })) as Refusal;
    expect([plea.reason, plea.facts.case, plea.facts.state, plea.facts.sentence]).toEqual([
      'court-already-decided',
      2,
      'pleaded',
      'muted in the realm for 30 days',
    ]);
    expect(amends()).toBe(0);
    // The rows say the owner's line and the court's.
    expect(wordRow('court-before-the-court', { entry: 41, case: 7 })).toBe('Entry 41 is before the court: case 7.');
    expect(wordRow('court-already-decided', plea.facts)).toBe('Case 2 was pleaded: muted in the realm for 30 days.');
    // No case: the seats' as ever.
    const plain = (await as(constable, () => ModerationApi.act({ act: 'mute', subject: beaSubject, node: 'realm', duration: '1d' }))) as ActDone;
    expect(((await amend(plain.entry, { lift: true })) as { ok: boolean }).ok).toBe(true);
  });

  it('⭐ a lapsed case is amendable again — its hold has ended, and the court never decided it', async () => {
    const filed = await muteWithProposal();
    await ModerationApi.setClockOffsetForTest(3 * DAY + MIN);
    // The amendment lapses the case first, then is the seat's.
    const answer = (await as(constable, () => ModerationApi.amend(filed.entry, { lift: true }))) as { ok: boolean };
    expect(answer.ok).toBe(true);
    expect(caseRow()).toMatchObject({ state: 'lapsed' });
  });

  it('⭐ two acts on one case in one moment: one passes, the other reads what it did (the court\'s one turn)', async () => {
    await muteWithProposal();
    const [plea, contest] = await Promise.all([as(bea, () => CourtApi.plead('1')), as(bea, () => CourtApi.contest({ words: '1 no' }))]);
    expect(plea).toEqual({ case: 1, sentence: 'muted in the realm for 30 days' });
    expect((contest as Refusal).reason).toBe('court-already-decided');
    expect(courtRows()).toHaveLength(1);
    expect(col('votes')).toHaveLength(0);
    // Two verdicts racing: one enters, the other finds the case decided.
    await muteWithProposal();
    const [a, b] = await Promise.all([as(juror, () => CourtApi.decide('2', 'lift')), as(juror, () => CourtApi.decide('2', 'uphold'))]);
    expect(a).toMatchObject({ case: 2, verdict: 'lifted' });
    expect((b as Refusal).reason).toBe('court-already-decided');
    expect(courtRows().filter((r) => (r.court as { case: number }).case === 2)).toHaveLength(1);
  });

  it('⭐ a refused --entry contest writes nothing: the statement is asked for before the case is filed', async () => {
    const hold = (await as(constable, () => ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: '1d' }))) as ActDone;
    const refused = (await as(bea, () => CourtApi.contest({ words: '   ', entry: hold.entry }))) as Refusal;
    expect([refused.reason, refused.facts]).toEqual(['court-needs-statement', { entry: hold.entry }]);
    expect(col('court_cases')).toHaveLength(0);
    expect(wordRow('court-needs-statement', { entry: 41 })).toBe('Say why: `court contest --entry 41 <your statement>`.');
  });

  it('⭐ told once: offline at the next entry, marked; never twice — and the jury pool at entry', async () => {
    // ⚠ Bea's body is still in the world (held after its connection
    // dropped) but nobody is signed in to read it: owed, not told.
    online = [];
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation(((id: string) => (id === juror.getPlayerId() ? juror : undefined)) as never);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((st: Stuff) => st instanceof Body) as never);
    await muteWithProposal();
    expect(caseRow()).toMatchObject({ toldFiled: false });
    const owed = await as(bea, () => CourtApi.owedNotices('account:bea', bea.getPlayerId()));
    expect(owed.map((m) => Mml.flatten(m.toString()))).toEqual([expect.stringContaining('court-notice-filed')]);
    expect(caseRow().toldFiled).toBe(true);
    expect(await as(bea, () => CourtApi.owedNotices('account:bea', bea.getPlayerId()))).toEqual([]);
    await as(bea, () => CourtApi.contest({ words: '1 because' }));
    const jury = await as(juror, () => CourtApi.owedNotices('account:founder', juror.getPlayerId()));
    expect(jury.map((m) => Mml.flatten(m.toString()))).toEqual([expect.stringContaining('court-notice-jury')]);
    expect(await as(juror, () => CourtApi.owedNotices('account:founder', juror.getPlayerId()))).toEqual([]);
    // ⛔ A body asks only for itself.
    await expect(as(cal, async () => CourtApi.owedNotices('account:bea', cal.getPlayerId()))).rejects.toThrow(/denied/);
  });

  it('⭐⭐ a verdict landing as somebody signs in and is told stays the verdict (sweep-2 review, turns)', async () => {
    online = [];
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation(((id: string) => (id === juror.getPlayerId() ? juror : undefined)) as never);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((st: Stuff) => st instanceof Body) as never);
    await muteWithProposal();
    await as(bea, () => CourtApi.contest({ words: '1 because' }));
    // The verdict lands between the reading of the waiting cases and the telling.
    const found = DocumentApi.findKept.bind(DocumentApi);
    let decided = false;
    let telling = false;
    vi.spyOn(DocumentApi, 'findKept').mockImplementation((async (...args: Parameters<typeof found>) => {
      const cases = await found(...args);
      if (args[1] === 'moderator') telling = true; // the lapse's own readings are done
      else if (telling && !decided && args[2].eq === 'contested') {
        decided = true;
        await as(juror, () => CourtApi.decide('1', 'lift'));
      }
      return cases;
    }) as never);
    const told = await as(juror, () => CourtApi.owedNotices('account:founder', juror.getPlayerId()));
    expect(told.map((m) => Mml.flatten(m.toString()))).toEqual([expect.stringContaining('court-notice-jury')]);
    expect(caseRow()).toMatchObject({ state: 'decided', toldJury: [juror.getIdentityPath()] });
  });

  it('⭐ at the door: an account the ban holds is told the outcome once', async () => {
    vi.mocked(PlayerApi.avatarsOfUser).mockImplementation((() => []) as never);
    await muteWithProposal();
    await as(bea, () => CourtApi.contest({ words: '1 because' }));
    await as(juror, () => CourtApi.decide('1', 'lift'));
    const interactive = { getUser: () => ({ _id: 'bea' }) } as unknown as Interactive;
    const login = makeStuff(() => new Login(interactive));
    const atDoor = (): Promise<Mml[]> =>
      ExecutionContextApi.runRoot(login, 'test', () => CourtApi.owedNotices('account:bea', null), { acting: { system: 'test' } });
    expect((await atDoor()).map((m) => Mml.flatten(m.toString()))).toEqual([expect.stringContaining('"verdict":"lifted"')]);
    expect(await atDoor()).toEqual([]);
  });

  /* ─── W4 — the overlay (D11, P17) ─── */

  /** Listen as the broadcast feed does: a live event registry, every court event heard. */
  /** A broadcasting host: a body that counts its re-published shows (court P17 — told locally). */
  class HostBody extends Body {
    public republished = 0;
    public republishShow(): void {
      this.republished += 1;
    }
  }
  /** A host in the jury pool (holds the court), and one who is not — made per test in {@link listening}. */
  let HOST: HostBody;
  let OTHER: HostBody;
  let HOST_ID = '';
  let OTHER_ID = '';

  async function listening(): Promise<{ verdicts: CourtVerdictEvent[]; pokes: number; flush: () => Promise<void> }> {
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);
    const heard = { verdicts: [] as CourtVerdictEvent[], pokes: 0, flush: async () => {
      for (let i = 0; i < 4; i++) await Promise.resolve();
    } };
    EventApi.on<CourtVerdictEvent>(Events.CourtVerdict, (e) => {
      heard.verdicts.push(e);
    });
    // ⭐ Court Day is told LOCALLY (P17): the court asks each signed-in host
    // who holds it (in the jury pool, broadcasting) to re-publish its show.
    HOST = makeStuffAtPath(() => new HostBody(), '/test/agent/host-body');
    HOST.account = 'host';
    HOST.setName('Host');
    OTHER = makeStuffAtPath(() => new HostBody(), '/test/agent/other-host-body');
    OTHER.account = 'other';
    OTHER.setName('Other');
    HOST_ID = HOST.getPlayerId();
    OTHER_ID = OTHER.getPlayerId();
    online = [bea, cal, HOST, OTHER];
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation(((id: string) =>
      [bea, cal, HOST, OTHER].find((b) => b.getPlayerId() === id)) as never);
    vi.mocked(CompactApi.inJuryPool).mockImplementation(async (s) => s === founder || s === juror || s === HOST);
    vi.spyOn(MixinApi, 'isBroadcastHost').mockImplementation(((s: unknown) => s === HOST || s === OTHER) as never);
    // The hosts online: each one's stream answers for its person.
    vi.spyOn(StreamApi, 'hostsOnline').mockImplementation((() =>
      [HOST, OTHER].map((h) => ({ getHost: () => h, republishShow: () => h.republishShow() }))) as never);
    return {
      verdicts: heard.verdicts,
      get pokes() {
        return HOST.republished;
      },
      flush: heard.flush,
    };
  }

  it('⭐ W4: Court Day is the contested cases only — by handle, the rule, the statement, the jury open; null when none is', async () => {
    try {
      const heard = await listening();
      expect(await CourtApi.courtDay(HOST_ID)).toBeNull();
      await muteWithProposal();
      // Filed, never contested: not on Court Day, and nothing told the feed.
      expect(await CourtApi.courtDay(HOST_ID)).toBeNull();
      await as(bea, () => CourtApi.contest({ words: '1 I was quoting the bill back at him.' }));
      await heard.flush();
      expect(heard.pokes).toBe(1);
      // Read with nobody acting, as the feed reads it.
      expect(await CourtApi.courtDay(HOST_ID)).toEqual({
        cases: [{ case: 1, who: 'Bea', rule: 'rule 1', statement: 'I was quoting the bill back at him.', advice: null }],
      });
      // ⭐ G5: Court Day is on the overlay of a host who holds the court — never another's,
      // and the other host is never told.
      expect(await CourtApi.courtDay(OTHER_ID)).toBeNull();
      expect(OTHER.republished).toBe(0);
      // A pleaded case never shows.
      const cal2 = (await as(constable, () =>
        ModerationApi.act({ act: 'mute', subject: { key: 'account:cal', playerId: 'cal-1', name: 'Cal' }, node: 'realm', duration: '3d', rule: 2, propose: '7d' }),
      )) as ActDone;
      expect(cal2.case?.number).toBe(2);
      await as(cal, () => CourtApi.plead('2'));
      expect(((await CourtApi.courtDay(HOST_ID)) ?? { cases: [] }).cases.map((c) => c.case)).toEqual([1]);
      // ⛔ No account, no evidence, no seat on the overlay.
      expect(Object.keys(((await CourtApi.courtDay(HOST_ID)) ?? { cases: [{}] }).cases[0]!).sort()).toEqual(['advice', 'case', 'rule', 'statement', 'who']);
      await as(juror, () => CourtApi.decide('1', 'uphold'));
      await heard.flush();
      expect(heard.pokes).toBe(2);
      expect(await CourtApi.courtDay(HOST_ID)).toBeNull();
    } finally {
      EventApi._clearAllForTesting();
    }
  });

  it('⭐ W4: a lapse of a contested case takes it off Court Day and tells the feed', async () => {
    try {
      const heard = await listening();
      await muteWithProposal();
      await as(bea, () => CourtApi.contest({ words: '1 a quote' }));
      await heard.flush();
      expect(heard.pokes).toBe(1);
      await ModerationApi.setClockOffsetForTest(4 * DAY);
      expect(await CourtApi.courtDay(HOST_ID)).toBeNull();
      await heard.flush();
      expect(heard.pokes).toBe(2);
      expect(caseRow()).toMatchObject({ state: 'lapsed' });
      // A lapse is no verdict: nothing on the ticker.
      expect(heard.verdicts).toEqual([]);
    } finally {
      EventApi._clearAllForTesting();
    }
  });

  it('⭐ W4: every verdict reaches the ticker by its row — the handle once contested, *a player* when nobody contested (G3)', async () => {
    try {
      const heard = await listening();
      await muteWithProposal();
      await as(bea, () => CourtApi.contest({ words: '1 a quote' }));
      await as(juror, () => CourtApi.decide('1', 'vary', '7d'));
      // Case 2: filed, never contested — decided on the record.
      await muteWithProposal();
      await as(juror, () => CourtApi.decide('2', 'uphold'));
      await heard.flush();
      expect(heard.verdicts.map((v) => v.line)).toEqual([
        `[court-verdict-ticker ${JSON.stringify({ case: 1, who: 'Bea', what: 'mute in the realm', verdict: 'varied to 7 days' })}]`,
        `[court-verdict-ticker ${JSON.stringify({ case: 2, who: 'a player', what: 'mute in the realm', verdict: 'upheld at 30 days' })}]`,
      ]);
      // A refused verdict tells nothing.
      await as(bea, () => CourtApi.decide('1', 'lift'));
      await heard.flush();
      expect(heard.verdicts).toHaveLength(2);
    } finally {
      EventApi._clearAllForTesting();
    }
  });
});

/** ⭐ A shipped reason row, worded as the game words it — so a test asserts the transcript's words. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): string {
  // A reason sits in its subsystem's folder (row-folders W3): find the shipped row by its word.
  const dir = fileURLToPath(new URL('../../../../../content/platform/content/reasons/', import.meta.url));
  const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r === `${code}.yaml` || r.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no shipped reason '${code}'`);
  const file = `${dir}${rel}`;
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  return Mml.flatten(makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`).say(facts).toString());
}

describe('W3 — the public log: outcomes and reversal rates (D12)', () => {
  let juror: Body;

  beforeEach(() => {
    juror = makeStuffAtPath(() => new Body(), '/test/agent/juror-body');
    juror.account = 'founder';
    juror.setName('Founder');
    vi.mocked(CompactApi.inJuryPool).mockImplementation(async (s) => s === founder || s === juror);
    online = [juror, bea, cal];
  });

  const statement = 'I was quoting the bill back at him.';

  /** Four cases on the constable's acts: varied, pleaded, lifted, upheld. */
  async function fourOutcomes(): Promise<void> {
    await muteWithProposal();
    await as(bea, () => CourtApi.contest({ words: `1 ${statement}` }));
    await as(juror, () => CourtApi.decide('1', 'vary', '7d'));
    await muteWithProposal();
    await as(bea, () => CourtApi.plead('2'));
    const hold = (await as(constable, () =>
      ModerationApi.act({ act: 'ban', subject: beaSubject, node: 'realm', duration: '1d', rule: 2 }),
    )) as ActDone;
    await as(bea, () => CourtApi.contest({ words: statement, entry: hold.entry }));
    await as(juror, () => CourtApi.decide('3', 'lift'));
    await muteWithProposal();
    await as(juror, () => CourtApi.decide('4', 'uphold'));
  }

  /** What could name the accused, or what they said. */
  const leaks = ['Bea', 'bea', 'account:bea', 'bea-1', statement];

  it('⭐ each outcome is a court row in the public log, by seat — the case and outcome, never the accused', async () => {
    await fourOutcomes();
    const log: LogRow[] = await ModerationApi.history('public');
    const court = log.filter((r) => r.act === 'court');
    expect(court.map((r) => r.line).sort()).toEqual([
      'case 1 · rule 1 · a constable · varied',
      'case 2 · rule 1 · a constable · pleaded',
      'case 3 · rule 2 · a constable · lifted',
      'case 4 · rule 1 · a constable · upheld',
    ]);
    expect(court.map((r) => r.court).sort((a, b) => a!.case - b!.case)).toEqual([
      { case: 1, outcome: 'varied' },
      { case: 2, outcome: 'pleaded' },
      { case: 3, outcome: 'lifted' },
      { case: 4, outcome: 'upheld' },
    ]);
    for (const r of log.filter((l) => l.act !== 'court')) expect(r.court).toBeNull();
    const forbidden = ['subjectKey', 'playerId', 'actorPlayerId', 'handle', 'statement', 'note', 'evidence'];
    for (const r of court) {
      for (const key of forbidden) expect(Object.keys(r)).not.toContain(key);
      expect(Object.keys(r.court!).sort()).toEqual(['case', 'outcome']);
    }
    const text = JSON.stringify(log);
    for (const leak of leaks) expect(text).not.toContain(leak);
  });

  it('⭐ the rate: every case on the seat\'s acts taken to court, the lifted and varied reversed or changed — read by nobody', async () => {
    await fourOutcomes();
    // A filed case nobody has answered is taken to court too.
    await muteWithProposal();
    // The web reads it anonymously: no actor in the context.
    const rates = await CourtApi.reversalRates();
    expect(rates).toEqual([{ seat: 'a constable', taken: 5, reversed: 2 }]);
    const text = JSON.stringify(rates);
    for (const leak of [...leaks, '/test/agent/juror-body', '/test/agent/constable']) expect(text).not.toContain(leak);
  });

  it('⭐ the rate writes nothing and reads no act: each seat from the seat its case stored', async () => {
    await fourOutcomes();
    StuffApi.clearAll();
    const holdFacts = vi.spyOn(ModerationApi, 'holdFacts');
    const before = JSON.stringify([...store.entries()]);
    expect(await CourtApi.reversalRates()).toEqual([{ seat: 'a constable', taken: 4, reversed: 2 }]);
    expect(holdFacts).not.toHaveBeenCalled();
    expect(JSON.stringify([...store.entries()])).toBe(before);
  });

  it('no case, no rate', async () => {
    expect(await CourtApi.reversalRates()).toEqual([]);
  });

  it("the row says the requirements' line", () => {
    expect(wordRow('court-seat-rate', { seat: 'a constable', taken: 12, reversed: 3 })).toBe(
      'a constable — 12 acts taken to court · 3 reversed or changed',
    );
    expect(wordRow('court-seat-rate', { seat: 'the High Constable', taken: 1, reversed: 0 })).toBe(
      'the High Constable — 1 act taken to court · 0 reversed or changed',
    );
  });
});

describe("W2 — the rows say the requirements' transcript", () => {
  const statement = 'I was quoting the bill back at him, read the line before it.';
  it.each([
    ['court-contested', { case: 7 }, 'Contested. Your statement is on the record; the court will decide case 7.'],
    ['court-contested-entry', { entry: 38, case: 8 }, 'Contested your hold (entry 38): case 8. Your statement is on the record.'],
    ['court-pleaded', { case: 9, sentence: 'banned from the plaza for 14 days' }, 'Accepted. Case 9 is closed and the sentence entered: banned from the plaza for 14 days.'],
    ['court-decided', { case: 7, verdict: 'varied to 7 days', advice: 'uphold 5 · lift 9 · vary 3' }, 'Case 7 decided: varied to 7 days. The advisory jury said: uphold 5 · lift 9 · vary 3.'],
    ['court-notice-decided', { case: 7, whose: 'your', what: 'mute in help', verdict: 'varied to 7 days' }, 'The court decided case 7: your mute in help is varied to 7 days.'],
    ['court-notice-decided', { case: 7, whose: 'the', what: 'mute in help', verdict: 'varied to 7 days' }, 'The court decided case 7: the mute in help is varied to 7 days.'],
    ['court-notice-pleaded', { case: 9, who: 'Cal', sentence: 'banned from the plaza for 14 days' }, 'Case 9: Cal accepted the proposed sentence — banned from the plaza for 14 days.'],
    ['court-notice-contested', { case: 7, who: 'Bea' }, 'Case 7: Bea contested; the court will decide.'],
    ['court-notice-jury', { case: 7 }, 'Case 7 is contested and awaits the court: `court case 7`.'],
    ['court-notice-lapsed', { case: 8 }, 'Case 8 lapsed: the hold ended before the court decided.'],
    ['court-notice-filed', { case: 7, what: 'muted in help', rule: 'rule 1', proposed: '30 days' }, 'A moderator asked the court to make your hold a sentence: case 7 — muted in help, rule 1; proposed: 30 days.\nAccept it (`court plead 7`) or contest it (`court contest 7 <your statement>`). The hold stands meanwhile.'],
    ['court-only-jury', {}, 'Only the jury pool decides a case.'],
    ['court-not-yours', { case: 7 }, "Case 7 isn't yours."],
    ['court-already-contested', { case: 7 }, 'Case 7 is already contested.'],
    ['court-already-decided', { case: 7, state: 'decided', verdict: 'varied to 7 days', sentence: '' }, 'Case 7 was decided: varied to 7 days.'],
    ['court-not-your-hold', { entry: 12 }, "Entry 12 isn't a hold on your account."],
    ['court-needs-statement', { case: 7 }, 'Say why: `court contest 7 <your statement>`.'],
    ['court-vary-needs-duration', { case: 7 }, 'Vary to what? `court decide 7 vary <duration>`.'],
    ['court-case-statement', { who: 'Bea', statement }, `Statement (Bea): "${statement}"`],
    // ⭐ paths W7: the jury is a poll under the case, named with the words that reach it.
    ['court-case-jury', { poll: 1, in: 'cases/1' }, 'The advisory jury: poll 1 under this case — `poll vote 1 <answer> --in cases/1`.'],
    ['court-case-jury', { poll: 1, in: 'cases/1', advice: 'uphold 5 · lift 9 · vary 3' }, 'The advisory jury: poll 1 under this case, closed — uphold 5 · lift 9 · vary 3.'],
    ['court-case', { case: 9, court: "the Compact's court", path: '/c/cases/9', who: 'a player', what: 'banned from the plaza', rule: 'rule 2', seat: 'a constable', state: 'pleaded', proposed: '14 days', sentence: '14 days', cited: 0 }, "Case 9 at the Compact's court (/c/cases/9) — a player, banned from the plaza (rule 2) by a constable. Pleaded.\nProposed: 14 days. Sentence entered: 14 days.\nEvidence: no line cited."],
    ['court-case', { case: 7, court: "the Compact's court", path: '/c/cases/7', who: 'Bea', what: 'muted in help', rule: 'rule 1', seat: 'a constable', state: 'decided', verdict: 'varied to 7 days', proposed: '30 days', cited: 1 }, "Case 7 at the Compact's court (/c/cases/7) — Bea, muted in help (rule 1) by a constable. Decided: varied to 7 days.\nProposed: 30 days.\nEvidence:"],
    ['court-no-such-court', { word: 'nowhere' }, 'There is no court called nowhere.'],
    ['court-hears-no-holds', { court: "Bea's court" }, "A hold is contested at the Compact's court, not at Bea's court."],
    ['court-own-case', { case: 7 }, 'Case 7 is about you — you cannot decide it.'],
    ['court-ambiguous', { word: 'court', paths: '/a/court, /b/court' }, 'court names more than one court: /a/court, /b/court. Give the path.'],
    ['court-no-such-case', { case: '9' }, 'There is no case 9.'],
    ['court-verdict-ticker', { case: 7, who: 'Bea', what: 'mute in help', verdict: 'varied to 7 days' }, 'COURT · case 7 · Bea · mute in help varied to 7 days'],
    ['court-filed', { proposed: 'permanent', case: 7 }, 'Asked the court for a permanent sentence: case 7.'],
    ['court-filed', { proposed: '30 days', case: 7 }, 'Asked the court for 30 days: case 7.'],
    ['moderation-muted', { where: 'help', seat: 'a constable', rule: 'rule 1', until: 'for 3 days more', entry: 41 }, 'You are muted in help by a constable (rule 1), for 3 days more. To contest, type `court contest --entry 41 <your statement>`.'],
  ])('%s', (code, facts, line) => {
    expect(wordRow(code, facts)).toBe(line);
  });
});
