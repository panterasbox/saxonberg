/**
 * ⭐⭐ What the floor does with nobody acting in it (sweep-2 review): it
 * catches up at boot (#319's other half), and it empties the seat of a closed
 * account (the second suite).
 *
 * A guild's vote is weighed by its members, and a group keeps no date for
 * when one came. Nobody can join or leave while the server is down, so a vote
 * that ended during the outage is counted before the doors open, on the
 * members it had when it closed. Elections and votes go through the real
 * document store; only the body, the group's list and the clock are stood in.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { AppApi } from '../../../../api/app';
import { DocumentApi } from '../../../../api/document';
import { RecordApi } from '../../../../api/record';
import { FloorApi } from '../../../../api/floor';
import { GroupApi } from '../../../../api/group';
import { CompactApi } from '../../../../api/compact';
import { VoteApi } from '../../../../api/vote';
import { PlayerApi } from '../../../../api/player';
import { PersistApi } from '../../../../api/persist';
import { ScheduleApi } from '../../../../api/schedule';
import { ChatApi } from '../../../../api/chat';
import { SocialApi } from '../../../../api/social';
import { SubscriptionApi } from '../../../../api/subscription';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { WorldClockApi } from '../../../../api/worldclock';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { ElectionLedger, type ElectionEvent, type ElectionRecord } from '../../../../lib/governance/ElectionLedger';
import { Body } from '../../../../lib/governance/Body';
import { Document } from '../../../../lib/persistence/Document';
import { Collections } from '../../../../lib/persistence/Collections';
import { installRecordTestDb, type RecordTestDb } from '../../../../lib/persistence/__tests__/record-test-db';
import { asModule, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { FloorLogic } from '../FloorLogic';

const GUILD = '/guild/moderators';
const FLOOR = '/platform/idea/api/FloorLogic#FloorLogic';
const ROLL = `${GUILD}/members`;
const AVATAR = '/platform/agent/Avatar/';
const WREN = `${AVATAR}wren-1`;
const ASH = `${AVATAR}ash-1`;
const MOSS = `${AVATAR}moss-1`;
const DAY = 86_400;

/** A guild of one house, its roll the group. */
const guild = (path: string): Body =>
  new Body(path, {
    name: "Moderators' Guild",
    calendarName: null,
    houses: [
      {
        key: 'members',
        name: "Moderators' Guild",
        short: 'members',
        roll: { kind: 'group', group: ROLL },
        counts: 'votes-act/4.5',
        seat: { title: 'Guild Master', name: 'Guild Master', office: null },
      },
    ],
    passes: 1,
    rule: { certifyWindowSeconds: 3 * DAY, seatVoteSeconds: 7 * DAY, secondLapseSeconds: 14 * DAY, floorLapseSeconds: 60 * DAY },
    executive: null,
    attests: null,
    laws: `${path}/rules`,
    crawl: false,
  } as never);

/** A voter's body, as a vote reads one. */
class Voter extends Idea {
  public account = '';
  public getUser(): unknown {
    return { _id: this.account, anonymous: false, compactCharacterId: () => `${this.account}-1` };
  }
  public getIsGuest(): boolean {
    return false;
  }
  public getPlayerId(): string {
    return `${this.account}-1`;
  }
}

let db: RecordTestDb;
let nowS: number;
let members: string[];

const boot = (): Promise<unknown> => ExecutionContextApi.runRoot(null, 'system:boot', () => FloorApi.catchUp(), { acting: { system: 'boot' } });
const holder = (path = GUILD): Promise<string | null> =>
  ExecutionContextApi.runRoot(FloorApi, 'test', () => StuffApi.singletonSync('/platform/idea/api/floor', () => new FloorLogic()).seatHolder(path, 'members'), {
    acting: { system: 'test' },
  }) as Promise<string | null>;

/** Open the guild's vote for its seat between Wren and Ash, closing at `closesAtS`. */
async function openVote(path: string, closesAtS: number): Promise<string> {
  const vote = (await asModule(FLOOR, () =>
    VoteApi.askOwned({
      question: 'Guild Master',
      answers: [WREN, ASH],
      where: { under: `${path}/elections/members/1`, as: { leaf: 'vote' } },
      secrecy: 'secret-changeable',
      method: 'ranked',
      counting: 'standing',
      weighs: { source: { kind: 'group', group: ROLL }, weighs: 'heads' },
      electorate: 'account',
      closesAtS,
      wipedWithAccounts: true,
    } as never),
  )) as string;
  await file(path, 1, [
    { kind: 'stood', subject: WREN, statement: 'Me.', atS: nowS },
    { kind: 'stood', subject: ASH, statement: 'No, me.', atS: nowS },
    { kind: 'closed', atS: nowS, support: 100, keep: 0 },
    { kind: 'vote-opened', vote, atS: nowS, closesAtS, candidates: [WREN, ASH] },
  ]);
  return vote;
}

/** File an election of a guild as the floor files one: its record, and its card. */
async function file(path: string, n: number, events: ElectionEvent[]): Promise<void> {
  const record: ElectionRecord = { house: 'members', n, events, wipedWithAccounts: true };
  await asModule(FLOOR, () => DocumentApi.fileKept('election', path, { ...record, ...new ElectionLedger(record).card() }, { n, house: 'members' }));
}

async function cast(who: string, vote: string, answer: number): Promise<void> {
  const account = who.split('/').pop()!.replace(/-1$/, '');
  const voter = makeStuffAtPath(() => new Voter(), who);
  voter.account = account;
  const floor = StuffApi.singletonSync('/platform/idea/api/floor', () => new FloorLogic());
  const refused = await ExecutionContextApi.runRoot(floor, 'test', () => VoteApi.cast(vote, [answer]), { acting: { actor: voter } });
  expect(refused).toBeNull();
}

/** The process ends: its logic, its wakes and its memory are gone; the records stay. */
function goDown(): void {
  StuffApi.clearAll();
}

beforeEach(() => {
  StuffApi.clearAll();
  db = installRecordTestDb();
  db.reset();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  vi.stubEnv('SESSION_SECRET', 'floor-catch-up-test');
  PersistApi._resetEncryptionKeyForTest();
  nowS = 1_000_000;
  members = [WREN, ASH, MOSS];
  db.seed(Collections.Users, ['wren', 'ash', 'moss'].map((a) => ({ _id: a, playerIds: [`${a}-1`] })));
  vi.spyOn(WorldClockApi, 'wallNowMs').mockImplementation(() => nowS * 1000);
  vi.spyOn(GroupApi, 'rollOf').mockImplementation(async () => [...members]);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Voter) as never);
  vi.spyOn(CompactApi, 'seatElected').mockResolvedValue({ ok: true, changed: true, priorHolderId: null });
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
  // What is said of it: the author's news, and the body's own feed.
  vi.spyOn(SocialApi, 'notice').mockResolvedValue(undefined);
  vi.spyOn(ChatApi, 'announce').mockResolvedValue(undefined);
  const real = StuffApi.singleton.bind(StuffApi);
  vi.spyOn(StuffApi, 'singleton').mockImplementation(((path: string, ...rest: unknown[]) =>
    path === '/platform/idea/catalogue/BodyCatalogue'
      ? Promise.resolve({ ensure: async (at: string) => guild(at) })
      : (real as (...a: unknown[]) => unknown)(path, ...rest)) as never);
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async (path: string) => {
    if (path.endsWith('/broken')) throw new Error('keeps its laws somewhere else');
    return guild(path);
  }) as never);
  vi.spyOn(proto as never, 'numberSetting' as never).mockImplementation((() => 1) as never);
  vi.spyOn(proto as never, 'rollRef' as never).mockImplementation((() => ({ source: { kind: 'group', group: ROLL }, weighs: 'heads' })) as never);
});

afterEach(() => {
  RecordApi._clearAllForTesting();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  PersistApi._resetEncryptionKeyForTest();
  StuffApi.clearAll();
});

describe('FloorApi.catchUp — a vote that ended while the server was down', () => {
  it('⭐⭐ is counted on the members it closed with, and its winner is seated with nobody looking', async () => {
    const vote = await openVote(GUILD, nowS + 7 * DAY);
    await cast(WREN, vote, 1);
    await cast(MOSS, vote, 2);
    // Moss votes, then leaves the guild: at the close the ballot weighs nothing.
    members = [WREN, ASH];
    goDown();
    nowS += 8 * DAY;

    await boot();
    // The first thing anybody does when the doors open is join.
    members = [WREN, ASH, MOSS];

    expect(await holder()).toBe(WREN);
    const filed = db.all(Collections.Documents) as Array<{ kind: string; data: { events: Array<{ kind: string; atS: number; winner?: string }> } }>;
    const counted = filed.find((d) => d.kind === 'election')!.data.events.find((e) => e.kind === 'counted');
    expect(counted).toMatchObject({ winner: WREN, atS: 1_000_000 + 7 * DAY });
  });

  it('⭐ the next close is woken for, though nobody reads the body', async () => {
    await openVote(GUILD, nowS + 7 * DAY);
    goDown();
    nowS += DAY;
    const armed = vi.spyOn(ScheduleApi, 'schedule').mockReturnValue({ id: 'wake' } as never);
    await boot();
    expect(await holder()).toBeNull();
    expect(armed.mock.calls.map((c) => c[0])).toEqual([6 * DAY * 1000]);
  });

  it('⭐ a body that will not load is said in the log, and stops neither the others nor the boot', async () => {
    await openVote('/guild/broken', nowS + DAY);
    const vote = await openVote(GUILD, nowS + DAY);
    await cast(ASH, vote, 2);
    goDown();
    nowS += 2 * DAY;
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await boot()).toEqual([
      { body: '/guild/broken', tookMs: expect.any(Number), failed: 'keeps its laws somewhere else' },
      { body: GUILD, tookMs: expect.any(Number), failed: null },
    ]);
    expect(String(said.mock.calls[0]?.[0])).toContain('/guild/broken');
    expect(await holder()).toBe(ASH);
  });

  it('⭐⭐ a tie with somebody gone in it: the one still standing has won, and no runoff is opened for the dead', async () => {
    const vote = await openVote(GUILD, nowS + DAY);
    await cast(ASH, vote, 1);
    await cast(MOSS, vote, 2);
    const election = (): { events: ElectionEvent[] } =>
      (db.all(Collections.Documents) as Array<{ kind: string; data: { events: ElectionEvent[] } }>).find((d) => d.kind === 'election')!.data;
    await file(GUILD, 1, [...election().events, { kind: 'withdrew', subject: ASH, atS: nowS, why: 'account-closed' } as never]);
    nowS += 2 * DAY;
    await boot();
    expect(election().events.some((e) => e.kind === 'runoff-opened')).toBe(false);
    expect(await holder()).toBe(WREN);
  });

  it('⭐⭐ a bill enacted by a server that stopped before its law was written: the law is written at the next boot, once', async () => {
    const vote = (await asModule(FLOOR, () =>
      VoteApi.askOwned({
        question: 'Bill 1, version 1',
        answers: ['support', 'oppose'],
        where: { under: `${GUILD}/bills/1`, as: { folder: 'votes', n: 1 } },
        secrecy: 'public',
        counting: 'standing',
        electorate: 'account',
        wipedWithAccounts: true,
      } as never),
    )) as string;
    const bill = {
      n: 1, title: 'Lamps', target: `${GUILD}/rules/lamps`, author: ASH, filedAtS: nowS, open: true, wipedWithAccounts: true,
      versions: [{ version: 1, author: ASH, atS: nowS, body: {} }],
      events: [
        { kind: 'seconded', version: 1, by: MOSS, atS: nowS, vote },
        { kind: 'crossed', version: 1, house: 'members', atS: nowS + 1 },
        { kind: 'certified', version: 1, house: 'members', atS: nowS + 2, by: WREN, support: 100, oppose: 0 },
      ],
    };
    await asModule(FLOOR, () => DocumentApi.fileKept('bill', GUILD, bill as never, { n: 1 }));
    const filed = (): { open: boolean; events: Array<{ kind: string }> } =>
      (db.all(Collections.Documents) as Array<{ kind: string; data: never }>).find((d) => d.kind === 'bill')!.data;
    const enact = vi.spyOn(DocumentApi, 'enactLaw').mockRejectedValue(new Error('the server stopped here'));
    vi.spyOn(AppApi, 'projectLaw').mockResolvedValue(undefined as never);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    nowS += DAY; // certified while the server was down, and with no executive that makes it law
    await boot();
    expect(filed().events.map((e) => e.kind)).toContain('enacted');
    expect(filed().open, 'said enacted, and its law is still owed').toBe(true);

    goDown();
    enact.mockClear();
    enact.mockResolvedValue(bill.target);
    // A step after the law fails the first time: everything it entails is done again.
    const told = vi.mocked(SocialApi.notice);
    told.mockClear();
    let closings = 0;
    vi.spyOn(AppApi, 'projectLaw').mockImplementation((async () => {
      if (closings++ === 0) throw new Error('stopped again');
    }) as never);
    await boot();
    goDown();
    await boot();
    expect(enact, 'the law, once').toHaveBeenCalledTimes(1);
    // ⭐ "Carried" was recorded and may not have been told: it is owed as well, and each telling has a key of its own.
    const said = told.mock.calls.map(([who, spec]) => [who, spec.reason, spec.once]);
    const carried = [ASH, 'floor-notice-carried', `${GUILD}/bills/1#2`];
    expect(said).toEqual([carried, carried, [ASH, 'floor-notice-law', `${GUILD}/bills/1#3`]]);
    expect(filed().open).toBe(false);
    expect(filed().events.filter((e) => e.kind === 'enacted')).toHaveLength(1);

    goDown();
    await boot();
    expect(enact, 'done once').toHaveBeenCalledTimes(1);
  });

  it('⭐⭐ a bill still on the open list never writes its law over one enacted after it (sweep-2 D229)', async () => {
    const laws = `${GUILD}/rules/lamps`;
    const enactment = async (n: number, atS: number, open: boolean): Promise<void> => {
      const vote = (await asModule(FLOOR, () =>
        VoteApi.askOwned({
          question: `Bill ${n}, version 1`, answers: ['support', 'oppose'], where: { under: `${GUILD}/bills/${n}`, as: { folder: 'votes', n: 1 } },
          secrecy: 'public', counting: 'standing', electorate: 'account', wipedWithAccounts: true,
        } as never),
      )) as string;
      const bill = {
        n, title: `Lamps ${n}`, target: laws, author: ASH, filedAtS: 1, open, wipedWithAccounts: true,
        versions: [{ version: 1, author: ASH, atS: 1, body: {} }],
        events: [{ kind: 'seconded', version: 1, by: MOSS, atS: 1, vote }, { kind: 'enacted', version: 1, atS, how: 'passed' }],
      };
      await asModule(FLOOR, () => DocumentApi.fileKept('bill', GUILD, bill as never, { n }));
    };
    const filed = (n: number): { open: boolean; events: Array<{ kind: string }> } =>
      (db.all(Collections.Documents) as Array<{ kind: string; data: { n: number } }>).find((d) => d.kind === 'bill' && d.data.n === n)!.data as never;
    const standing = { by: [] as string[] };
    const read = DocumentApi.read.bind(DocumentApi);
    vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) =>
      path === laws ? { getKind: () => 'law', getData: () => ({ enactment: { deliberation: standing.by } }) } : read(path)) as never);
    const enact = vi.spyOn(DocumentApi, 'enactLaw').mockImplementation(async (billPath: string) => {
      standing.by = [billPath];
      return laws;
    });
    // A step after the law keeps failing.
    const project = vi.spyOn(AppApi, 'projectLaw').mockRejectedValue(new Error('a number did not word'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await enactment(5, nowS, true);
    await boot();
    expect(standing.by).toEqual([`${GUILD}/bills/5`]);
    expect(filed(5).open, 'still owed the steps after its law').toBe(true);

    // Bill 7 amends the same law and is enacted; bill 5 is tried again.
    await enactment(7, nowS + 10, false);
    standing.by = [`${GUILD}/bills/7`];
    goDown();
    nowS += 1000;
    await boot();
    expect(enact, 'written once').toHaveBeenCalledTimes(1);
    expect(standing.by).toEqual([`${GUILD}/bills/7`]);

    // Bill 6's law was never written at all, and it is older than the one standing.
    await enactment(6, nowS - 995, true);
    project.mockResolvedValue(undefined as never);
    goDown();
    await boot();
    expect(enact).toHaveBeenCalledTimes(1);
    expect([filed(5).open, filed(6).open]).toEqual([false, false]);
  });

  it('⭐ a body with nothing under way costs nothing: it is not read', async () => {
    await file(GUILD, 1, [{ kind: 'seated', subject: WREN, atS: nowS, vote: '/v/1' }]);
    expect(await boot()).toEqual([]);
  });

  it('is the boot’s alone', async () => {
    await expect(async () => ExecutionContextApi.runRoot(null, 'elsewhere', async () => FloorApi.catchUp(), { acting: { system: 'test' } })).rejects.toThrow(/denied FloorApi.catchUp/);
  });
});

describe('FloorApi.vacateSeatsOf — the holder closes their account', () => {
  const PLAYERS = '/platform/idea/api/PlayerLogic#PlayerLogic';
  const close = (...who: string[]): Promise<unknown> => asModule(PLAYERS, () => FloorApi.vacateSeatsOf(who)) as Promise<unknown>;
  const election = (n: number): { events: Array<{ kind: string; subject?: string }> } =>
    (db.all(Collections.Documents) as Array<{ kind: string; data: { n: number; events: Array<{ kind: string }> } }>).find((d) => d.kind === 'election' && d.data.n === n)!.data;
  const kinds = (n: number): string[] => election(n).events.map((e) => e.kind);

  it('⭐⭐ the seat is vacant, after a restart too; what was decided stays, and the house elects again', async () => {
    const vote = await openVote(GUILD, nowS + DAY);
    await cast(WREN, vote, 1);
    nowS += 2 * DAY;
    await boot();
    expect(await holder()).toBe(WREN);

    expect(await close(WREN)).toBe(1);
    members = [ASH, MOSS];
    expect(await holder()).toBeNull();
    expect(kinds(1).slice(-3)).toEqual(['counted', 'seated', 'vacated']);
    goDown();
    expect(await holder()).toBeNull();

    await file(GUILD, 2, [{ kind: 'seated', subject: ASH, atS: nowS + 1, vote: '/v/2' }]);
    expect(await holder()).toBe(ASH);
    // Somebody else's account closing empties nothing.
    expect(await close(MOSS)).toBe(0);
    expect(await holder()).toBe(ASH);
  });

  it('⭐ a vote that ended unread seats its winner first, so the seat it filled is the one emptied', async () => {
    const vote = await openVote(GUILD, nowS + DAY);
    await cast(WREN, vote, 1);
    nowS += 2 * DAY;
    expect(await close(WREN)).toBe(1);
    expect(kinds(1).slice(-3)).toEqual(['counted', 'seated', 'vacated']);
    expect(await holder()).toBeNull();
  });

  it('⭐⭐ standing in an open vote, they can still be ranked first and never be seated: nominations open again without them', async () => {
    const vote = await openVote(GUILD, nowS + DAY);
    await cast(ASH, vote, 1);
    await cast(MOSS, vote, 1);
    expect(await close(WREN)).toBe(0);
    members = [ASH, MOSS];
    nowS += 2 * DAY;
    await boot();
    expect(await holder()).toBeNull();
    expect(election(1).events.at(-1)).toMatchObject({ kind: 'reopened', why: 'winner-ineligible', subject: WREN });
    expect(CompactApi.seatElected).not.toHaveBeenCalled();
    expect(new ElectionLedger(election(1) as never).candidates().map((c) => c.subject)).toEqual([ASH]);
  });

  it('⭐ with a bill open: the count they held is released, since nobody is left who could', async () => {
    await file(GUILD, 1, [{ kind: 'seated', subject: WREN, atS: nowS, vote: '/v/1' }]);
    const vote = (await asModule(FLOOR, () =>
      VoteApi.askOwned({
        question: 'Bill 1, version 1',
        answers: ['support', 'oppose'],
        where: { under: `${GUILD}/bills/1`, as: { folder: 'votes', n: 1 } },
        secrecy: 'public',
        counting: 'standing',
        electorate: 'account',
        wipedWithAccounts: true,
      } as never),
    )) as string;
    const bill = {
      n: 1, title: 'Lamps', target: `${GUILD}/rules/lamps`, author: ASH, filedAtS: nowS, open: true, wipedWithAccounts: true,
      versions: [{ version: 1, author: ASH, atS: nowS, body: {} }],
      events: [
        { kind: 'seconded', version: 1, by: MOSS, atS: nowS, vote },
        { kind: 'crossed', version: 1, house: 'members', atS: nowS + 1 },
        { kind: 'held', version: 1, house: 'members', atS: nowS + 2, by: WREN, reason: 'a word first' },
      ],
    };
    await asModule(FLOOR, () => DocumentApi.fileKept('bill', GUILD, bill as never, { n: 1 }));
    nowS += 10;
    expect(await close(WREN)).toBe(1);
    const events = (db.all(Collections.Documents) as Array<{ kind: string; data: { events: Array<{ kind: string; by?: string }> } }>).find((d) => d.kind === 'bill')!.data.events;
    expect(events[3]).toMatchObject({ kind: 'released', version: 1, house: 'members', by: WREN, atS: nowS });
  });

  it('a body that fails is logged, and the others are asked', async () => {
    await file(GUILD, 1, [{ kind: 'seated', subject: WREN, atS: nowS, vote: '/v/1' }]);
    await file('/guild/broken', 1, [{ kind: 'seated', subject: WREN, atS: nowS, vote: '/v/9' }]);
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await close(WREN)).toBe(1);
    expect(String(said.mock.calls[0]?.[0])).toContain('/guild/broken');
  });

  it('is the account closing’s alone', async () => {
    await expect(async () => ExecutionContextApi.runRoot(null, 'elsewhere', async () => FloorApi.vacateSeatsOf([WREN]), { acting: { system: 'test' } })).rejects.toThrow(
      /denied FloorApi.vacateSeatsOf/,
    );
  });
});
