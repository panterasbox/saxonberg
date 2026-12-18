/**
 * ⭐⭐ Bodies W10 — the mechanism for any body, proven on the fixture body
 * (bodies plan D161: the Testbed Assembly, shaped like the Moderators'
 * Guild — private, organization-held, headed by its own seat, one house of
 * heads, no executive, its own rule numbers), white-box over the raw logic
 * (`ProxyApi.RAW_TARGET`, the sanctioned seam):
 *
 * - the declaration parses (a seat's roll, a kept seat, no executive) and a
 *   malformed one refuses, naming what is wrong;
 * - ⭐ risk A/D133: a body whose laws are not its holder's, or whose roll
 *   names a seat of an organization that does not hold its path, is a
 *   defect the floor refuses to act in — the audit: a body at `/home/<x>`
 *   declaring `laws: /compact/law` causes no write outside `/home/<x>`, and
 *   the enactment refuses it a second time;
 * - `fileKept` (paths S3, S4): the path derived, the number taken in the
 *   folder's turn, and every wrong door refused;
 * - ⭐ risk C/D152: every public read refuses a non-reader with the store's
 *   own line and serves a reader; every member act refuses someone off the
 *   roll with `floor-not-on-roll`; the books are read as the world, so a
 *   wake (no actor) walks;
 * - ⭐ risk B/D151: the seat is read from inside the body's own write turn
 *   without waiting, walking or asking a reader;
 * - the PM's `config` does not move the fixture's windows (G-B4);
 * - a kept seat's seating fires the office-changed event (G-B6, D156).
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { FloorLogic } from '../FloorLogic';
import BodyCatalogue from '../../catalogue/BodyCatalogue';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { AccessApi } from '../../../../api/access';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { EventApi } from '../../../../api/event';
import { CommandApi } from '../../../../api/command';
import { CompactApi } from '../../../../api/compact';
import { ParcelApi } from '../../../../api/parcel';
import { VoteApi } from '../../../../api/vote';
import { SubjectApi } from '../../../../api/subject';
import { Events } from '../../../../lib/events';
import { Refusal } from '../../../../lib/errors';
import { Mml } from '../../../../api/mml';
import { Body } from '../../../../lib/governance/Body';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';
import type { ElectionRecord } from '../../../../lib/governance/ElectionLedger';

const FIXTURE_FILE = fileURLToPath(new URL('../../../../../../../content/test-fixtures/content/bodies/assembly.yaml', import.meta.url));
const ORG = '/world/testbed/idea/assembly';
const AVATAR = '/platform/agent/Avatar/';
const WREN = `${AVATAR}wren-1`;

const parser = (): BodyCatalogue => makeStuff(() => new BodyCatalogue());

/** The fixture body, parsed as the installer parses it. */
function fixture(): Body {
  const { path, ...data } = parseYaml(readFileSync(FIXTURE_FILE, 'utf8')) as Record<string, unknown>;
  return parser().parse(data, String(path));
}

/** The raw logic, its actor and its body rigged: `member` on the roll or not, `reader` of the body's path or not. */
function rig(body: Body, opts: { member: boolean; reader: boolean }) {
  const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
  vi.spyOn(proto as never, 'member' as never).mockImplementation((() => ({
    body: { getIdentityPath: () => WREN, getPlayerId: () => 'wren-1' },
    subject: WREN,
    homeKey: 'wren-1',
    compact: true,
    playerIds: ['wren-1'],
    accountKey: 'account:wren',
  })) as never);
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async () => body) as never);
  vi.spyOn(proto as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
  vi.spyOn(proto as never, 'allBills' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto as never, 'electionsFiled' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto as never, 'billNumbered' as never).mockImplementation((async () => null) as never);
  vi.spyOn(SubjectApi, 'subjectAt').mockResolvedValue(null);
  const roll = opts.member ? [{ accountKey: 'account:wren', subject: WREN, scalar: 1 }] : [];
  vi.spyOn(proto as never, 'rollFor' as never).mockImplementation((async () => roll) as never);
  vi.spyOn(proto as never, 'numberSetting' as never).mockImplementation((() => 1) as never);
  const read = vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(opts.reader);
  return { raw: logic(), read };
}

/**
 * The raw logic (`ProxyApi.RAW_TARGET`), each of its methods run inside a
 * frame rooted at its own proxy — as the facade's forwarding call runs it —
 * so the gates it asks (`AccessApi.asWorld`'s) see the logic as the caller.
 */
function logic(): FloorLogic {
  StuffApi.clearAll();
  const proxy = makeStuffAtPath(() => new FloorLogic(), '/platform/idea/api/floor');
  const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]!;
  return new Proxy(raw, {
    get(target, key) {
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) =>
        ExecutionContextApi.runRoot(proxy, 'test', () => (value as (...a: unknown[]) => unknown).apply(target, args), {
          acting: { system: 'test' },
        });
    },
  });
}

const reasonOf = (x: unknown): string | null =>
  x instanceof Refusal ? x.reason : x !== null && typeof x === 'object' && 'reason' in x ? String((x as { reason: unknown }).reason) : null;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the fixture body parses; a malformed declaration refuses (D126, D129, D130)', () => {
  it('⭐ one house of heads by a seat of its holder, a kept seat, no executive, its own rule', () => {
    const body = fixture();
    expect(body.getPath()).toBe('/world/testbed/assembly');
    expect(body.getHouses()).toEqual([
      {
        key: 'members',
        name: 'Testbed Assembly',
        short: 'Testbed Assembly',
        roll: { kind: 'position', position: 'member' },
        counts: 'votes-act/4.5',
        seat: { kind: 'kept', title: 'Chair', name: 'Chair of the Testbed Assembly' },
      },
    ]);
    expect(body.getExecutive()).toBeNull();
    expect(body.getAttests()).toEqual({ office: 'clerk-of-the-courts' });
    expect(body.gatesDrafting()).toBe(true);
    expect(body.electorate()).toBe('account');
    expect(body.shape()).toEqual({ houses: ['members'], passes: 1, executive: false });
  });

  it('refuses a retired weighing or no method, a self-kept executive, a seat with no name, two roll kinds', () => {
    const { path: _p, ...good } = parseYaml(readFileSync(FIXTURE_FILE, 'utf8')) as Record<string, unknown>;
    const house = (good.houses as Record<string, unknown>[])[0]!;
    const bad = (patch: Record<string, unknown>, h: Record<string, unknown> = {}): (() => unknown) => () =>
      parser().parse({ ...good, ...patch, houses: [{ ...house, ...h }] }, '/x/body');
    expect(bad({}, { weighs: 'heads' })).toThrow(/unknown key 'weighs'/);
    expect(bad({}, { counts: undefined })).toThrow(/counts must cite the provision it counts by/);
    expect(bad({}, { counts: 'by head' })).toThrow(/counts must cite the provision it counts by/);
    expect(bad({ executive: { title: 'Steward', name: 'the Steward' } })).toThrow(/has no election \(not built\)/);
    expect(bad({}, { seat: { title: 'Chair' } })).toThrow(/names itself in full/);
    expect(bad({}, { roll: { position: 'member', group: true } })).toThrow(/roll must be one of/);
  });
});

describe('⭐ risk A — a body acts only in its own title (D126, D133)', () => {
  const realBody = FloorLogic.prototype as unknown as { bindTitle(body: Body): Promise<void> };

  function bind(body: Body, owners: Record<string, { kind: 'organization' | 'player'; templatePath: string } | null>) {
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string) => {
      const hit = Object.keys(owners).filter((p) => path === p || path.startsWith(`${p}/`)).sort((a, b) => b.length - a.length)[0];
      return hit !== undefined ? owners[hit]! : null;
    });
    const proxy = StuffApi.createSync(() => new FloorLogic());
    const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]! as unknown as typeof realBody;
    return raw.bindTitle(body);
  }

  it('the fixture binds its seat roll to its holder organization', async () => {
    const org = { getPosition: (k: string) => (k === 'member' ? { key: 'member' } : undefined) };
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(org as never);
    const { MixinApi } = await import('../../../../api/mixin');
    vi.spyOn(MixinApi, 'isOrganization').mockReturnValue(true);
    await expect(bind(fixture(), { '/world/testbed/assembly': { kind: 'organization', templatePath: ORG } })).resolves.toBeUndefined();
  });

  it("⭐ a roll naming a seat of an organization that does not hold the path refuses; so does a seat it does not have", async () => {
    const { MixinApi } = await import('../../../../api/mixin');
    vi.spyOn(MixinApi, 'isOrganization').mockReturnValue(true);
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue({ getPosition: () => undefined } as never);
    await expect(bind(fixture(), { '/world/testbed/assembly': { kind: 'player', templatePath: '/home/x' } })).rejects.toThrow(
      /no organization holds its path/,
    );
    await expect(bind(fixture(), { '/world/testbed/assembly': { kind: 'organization', templatePath: ORG } })).rejects.toThrow(
      /does not have/,
    );
  });

  it("⭐⭐ the audit: a body at /home/<x> declaring laws: /compact/law is refused before any act writes", async () => {
    const { path: _p, ...data } = parseYaml(readFileSync(FIXTURE_FILE, 'utf8')) as Record<string, unknown>;
    const rogue = parser().parse(
      { ...data, laws: '/compact/law', houses: [{ key: 'members', roll: { stock: 'capital' }, counts: 'votes-act/4.4', seat: { title: 'Chair', name: 'Chair' } }] },
      '/home/x-1/gov',
    );
    await expect(
      bind(rogue, {
        '/home/x-1': { kind: 'player', templatePath: '/home/x-1' },
        '/compact': { kind: 'organization', templatePath: '/compact/executive' },
      }),
    ).rejects.toThrow(/not under its path nor held by its holder/);
    // Everything else it could write is derived from its own path.
    expect(rogue.billPath(1)).toBe('/home/x-1/gov/bills/1');
    expect(rogue.electionPath('members', 1)).toBe('/home/x-1/gov/elections/members/1');
    expect(rogue.floorSubject()).toBe('/home/x-1/gov/floor');
    expect(rogue.roomPath('members')).toBe('/home/x-1/gov/members');
  });
});

describe('the books — DocumentApi.fileKept (D132; paths D3) and the enactment pin (D133)', () => {
  let rows: Record<string, unknown>[];

  beforeEach(() => {
    rows = [];
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(
      withSaveMany({
        isConnected: () => true,
        find: vi.fn(async (_c: string, q: Record<string, unknown>) => rows.filter((r) => q.path === undefined || r.path === q.path)),
        findOne: vi.fn(async (_c: string, q: Record<string, unknown>) => rows.find((r) => r.path === q.path) ?? null),
        save: vi.fn(async (_c: string, d: Record<string, unknown>) => {
          const at = rows.findIndex((r) => r.path === d.path);
          if (at >= 0) rows[at] = d;
          else rows.push(d);
          return d;
        }),
        delete: vi.fn(async () => undefined),
      }) as unknown as PersistenceManager,
    );
  });

  const asFloor = <T>(fn: () => Promise<T>): Promise<T> =>
    ExecutionContextApi.runRoot(makeStuff(() => new FloorLogic()), 'test', fn, { acting: { system: 'test' } });

  it('refuses any caller but the kind\'s keeper, and the plain save of a bill', async () => {
    await expect((async () => DocumentApi.fileKept('bill', '/world/testbed/assembly', {}, { n: 1 }))()).rejects.toThrow(/denied/);
    // ⭐ The floor keeps bills and elections — not a hire, whose keeper is the employment logic.
    await expect(asFloor(async () => DocumentApi.fileKept('hire', '/world/testbed/idea/assembly', {}, { n: 'next' }))).rejects.toThrow(/denied/);
    await expect(asFloor(async () => DocumentApi.readKept('hire', '/world/testbed/idea/assembly/hires/1'))).rejects.toThrow(/denied/);
    await expect(asFloor(async () => DocumentApi.deleteKept('hire', '/world/testbed/idea/assembly/hires/1'))).rejects.toThrow(/denied/);
    await expect(DocumentApi.save('/world/testbed/assembly/bills/1', 'bill', {})).rejects.toMatchObject({ reason: expect.any(String) });
  });

  it('refuses a kind not filed: kept, a segment that is not one, a bad number, a named record with a number', async () => {
    const parent = '/world/testbed/assembly';
    await expect(asFloor(async () => DocumentApi.fileKept('subject', parent, {}, { n: 1 }))).rejects.toThrow(/denied/);
    await expect(asFloor(() => DocumentApi.fileKept('election', parent, {}, { n: 1, house: 'Capital/x' }))).rejects.toThrow(
      /not one segment/,
    );
    await expect(asFloor(() => DocumentApi.fileKept('bill', parent, {}, { n: 0 }))).rejects.toThrow(/not a record number/);
    await expect(asFloor(() => DocumentApi.fileKept('bill', parent, {}, { n: 1, leaf: 'x' }))).rejects.toThrow(/takes no number/);
  });

  it('⭐ derives the path and takes the next number inside the folder\'s turn — two at one moment never share one (S4)', async () => {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'organization', templatePath: ORG });
    const parent = '/world/testbed/assembly';
    const bill = (title: string): Record<string, unknown> => ({
      title,
      target: `${parent}/rules/x`,
      author: WREN,
      filedAtS: 0,
      versions: [],
      events: [],
    });
    const [a, b] = await Promise.all([
      asFloor(() => DocumentApi.fileKept('bill', parent, bill('a'), { n: 'next' })),
      asFloor(() => DocumentApi.fileKept('bill', parent, bill('b'), { n: 'next' })),
    ]);
    expect([a.n, b.n].sort()).toEqual([1, 2]);
    expect(rows.map((r) => r.path).sort()).toEqual([`${parent}/bills/1`, `${parent}/bills/2`]);
    // A numbered record carries its number; the owner stamped is the title holder.
    expect(rows.find((r) => r.path === a.path)).toMatchObject({ owner: ORG, data: { n: a.n } });
    // A house is a folder of its own, numbered on its own.
    const election = await asFloor(() =>
      DocumentApi.fileKept('election', parent, { house: 'members', events: [] }, { n: 'next', house: 'members' }),
    );
    expect(election).toEqual({ path: `${parent}/elections/members/1`, n: 1 });
    // Filed again at its number — and after the nightly reset empties the folder, 1 again.
    expect(await asFloor(() => DocumentApi.fileKept('bill', parent, bill('a'), { n: a.n! }))).toEqual({ path: a.path, n: a.n });
    rows.length = 0;
    expect((await asFloor(() => DocumentApi.fileKept('bill', parent, bill('c'), { n: 'next' }))).n).toBe(1);
  });

  it('⭐ the keeper strikes its own record by the kept door; another kind at the path is not its to strike (W3b)', async () => {
    const parent = '/world/testbed/assembly';
    rows.push({ _id: 'b1', path: `${parent}/bills/1`, kind: 'bill', owner: ORG, data: { n: 1 } });
    expect(await asFloor(() => DocumentApi.deleteKept('election', `${parent}/bills/1`))).toBe(false);
    expect(await asFloor(() => DocumentApi.deleteKept('bill', `${parent}/bills/1`))).toBe(true);
    expect(await asFloor(() => DocumentApi.deleteKept('bill', `${parent}/bills/2`))).toBe(false);
  });

  it('⭐ the enactment refuses a target outside its body\'s laws, and laws its holder does not hold', async () => {
    const bill = (target: string) => ({
      kind: 'bill',
      owner: '',
      data: { target, versions: [{ version: 1, body: { title: 't' } }], events: [{ kind: 'enacted', version: 1, atS: 0 }] },
    });
    rows.push({ path: '/world/testbed/assembly', kind: 'body', owner: '', data: { name: 'Testbed Assembly', laws: '/world/testbed/assembly/rules' } });
    rows.push({ path: '/world/testbed/assembly/bills/1', ...bill('/compact/law/standing-act') });
    await expect(asFloor(() => DocumentApi.enactLaw('/world/testbed/assembly/bills/1', 'law'))).rejects.toThrow(/outside its body's laws/);
    rows.push({ path: '/home/x-1/gov', kind: 'body', owner: '', data: { name: 'gov', laws: '/compact/law' } });
    rows.push({ path: '/home/x-1/gov/bills/1', ...bill('/compact/law/standing-act') });
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (p: string) =>
      p.startsWith('/home/') ? { kind: 'player', templatePath: '/home/x-1' } : { kind: 'organization', templatePath: '/compact/executive' },
    );
    await expect(asFloor(() => DocumentApi.enactLaw('/home/x-1/gov/bills/1', 'law'))).rejects.toThrow(/its holder does not hold/);
    expect(rows.some((r) => String(r.path).startsWith('/compact/law'))).toBe(false);
  });
});

describe('⭐ risk C — the private body: readers read, members act, strangers neither (D128, D152)', () => {
  const READS: Array<[string, (raw: FloorLogic) => Promise<unknown>]> = [
    ['docket', (raw) => raw.docket('/world/testbed/assembly')],
    ['bill', (raw) => raw.bill('1', '/world/testbed/assembly')],
    ['chamber', (raw) => raw.chamber('members', '/world/testbed/assembly')],
    ['elections', (raw) => raw.elections('/world/testbed/assembly')],
    ['election', (raw) => raw.election('members', '/world/testbed/assembly')],
    ['mine', (raw) => raw.mine('/world/testbed/assembly')],
  ];

  for (const [name, read] of READS) {
    it(`${name}: refused to a non-reader with the store's line; a reader is served`, async () => {
      const { raw } = rig(fixture(), { member: false, reader: false });
      const refused = await read(raw);
      expect(reasonOf(refused)).toBe('document-read-denied');
      expect((refused as Refusal).facts).toEqual({ path: '/world/testbed/assembly' });
      vi.restoreAllMocks();
      const reader = rig(fixture(), { member: true, reader: true });
      expect(reasonOf(await read(reader.raw))).not.toBe('document-read-denied');
    });
  }

  const ACTS: Array<[string, (raw: FloorLogic) => Promise<unknown>]> = [
    ['draft', (raw) => raw.draft('Publish every tally', undefined, '/world/testbed/assembly')],
    ['second', (raw) => raw.second('1', '/world/testbed/assembly')],
    ['hold', (raw) => raw.hold('1', 'support', '/world/testbed/assembly')],
    ['drop', (raw) => raw.drop('1', '/world/testbed/assembly')],
    ['amend', (raw) => raw.amend('1', '/world/testbed/assembly')],
    ['stand', (raw) => raw.stand(['a statement'], '/world/testbed/assembly')],
    ['withdraw', (raw) => raw.withdraw([], '/world/testbed/assembly')],
    ['closing', (raw) => raw.closing([], 'close', '/world/testbed/assembly')],
    ['ballot', (raw) => raw.ballot(['Wren'], '/world/testbed/assembly')],
  ];

  for (const [name, act] of ACTS) {
    it(`${name}: someone off the roll is told so, by the body's name — before anything else`, async () => {
      const { raw } = rig(fixture(), { member: false, reader: true });
      expect(await act(raw)).toEqual({ ok: false, reason: 'floor-not-on-roll', facts: { body: 'Testbed Assembly' } });
    });
  }

  it('the books are read as the world — a wake with no actor reads them', async () => {
    const systems: Array<string | null> = [];
    vi.spyOn(DocumentApi, 'list').mockImplementation(async () => {
      systems.push(ExecutionContextApi.actingSystem());
      return [] as StoredDocument[];
    });
    const raw = logic() as unknown as {
      allBills(body: Body): Promise<unknown[]>;
      electionsFiled(body: Body, house: unknown): Promise<unknown[]>;
    };
    const body = fixture();
    await raw.allBills(body);
    await raw.electionsFiled(body, body.getHouses()[0]);
    expect(systems).toEqual(['floor', 'floor']);
  });
});

describe('⭐ risk B — the seat is read from inside a floor write, without waiting (D151)', () => {
  it('seatHolder inside the body\'s own write turn: no turn, no walk, no reader asked', async () => {
    const body = fixture();
    const seated: ElectionRecord = {
      house: 'members',
      n: 1,
      events: [{ kind: 'seated', subject: WREN, atS: 10, vote: 3 }],
      wipedWithAccounts: true,
    };
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue({ ensure: async () => body } as never);
    vi.spyOn(DocumentApi, 'list').mockResolvedValue([{ getKind: () => 'election', getPath: () => '/world/testbed/assembly/elections/members/1', getData: () => seated }] as never);
    const read = vi.spyOn(AccessApi, 'mayRead');
    const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
    const walk = vi.spyOn(proto as never, 'reconcile' as never);
    const raw = logic() as unknown as {
      inTurn<T>(body: Body, step: () => Promise<T>): Promise<T>;
      seatHolder(bodyPath: string, houseKey: string): Promise<string | null>;
    };
    const inside = await Promise.race([
      raw.inTurn(body, async () => raw.seatHolder(body.getPath(), 'members')),
      new Promise((resolve) => setTimeout(() => resolve('deadlocked'), 2000)),
    ]);
    expect(inside).toBe(WREN);
    expect(read).not.toHaveBeenCalled();
    expect(walk).not.toHaveBeenCalled();
  });

  it('a vacant kept seat answers null (its caretaker then acts)', async () => {
    const body = fixture();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue({ ensure: async () => body } as never);
    vi.spyOn(DocumentApi, 'list').mockResolvedValue([]);
    const raw = logic();
    expect(await raw.seatHolder(body.getPath(), 'members')).toBeNull();
  });
});

describe('the body\'s own rule and seat', () => {
  it("⭐ G-B4: the PM's config does not move the fixture's windows", () => {
    const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
    vi.spyOn(proto as never, 'numberSetting' as never).mockImplementation((() => 999) as never);
    const proxy = StuffApi.createSync(() => new FloorLogic());
    const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]! as unknown as { ruleOf(body: Body): unknown };
    expect(raw.ruleOf(fixture())).toEqual({
      carryShare: 0.34,
      quorumShare: 0.34,
      buildPeriodS: 3600,
      secondLapseS: 86400,
      floorLapseS: 604800,
      certifyWindowS: 7200,
      vetoWindowS: 999,
      seatVoteS: 86400,
    });
  });

  it('⭐ G-B6: a kept seat filled by its election is announced on the office bus, keyed by the body and house', async () => {
    const body = fixture();
    const emitted: unknown[] = [];
    vi.spyOn(EventApi, 'emit').mockImplementation(((name: string, e: unknown) => {
      if (name === Events.OfficeChanged) emitted.push(e);
    }) as never);
    const worded: Array<[string, Record<string, unknown>]> = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (reason: string, facts: Record<string, unknown>) => {
      worded.push([reason, facts]);
      return { line: Mml.text('The Testbed Assembly elected Wren as its Chair.'), topic: 'system' };
    }) as never);
    const seated = vi.spyOn(CompactApi, 'seatElected');
    const proto = FloorLogic.prototype as unknown as Record<string, unknown>;
    vi.spyOn(proto as never, 'nameOf' as never).mockImplementation((async () => 'Wren') as never);
    const appended: unknown[] = [];
    vi.spyOn(proto as never, 'appendElection' as never).mockImplementation((async (_b: Body, _r: unknown, events: unknown[]) => {
      appended.push(...events);
    }) as never);
    vi.spyOn(VoteApi, 'rankedResult').mockResolvedValue({ winner: 1, tied: [], rounds: [], rankings: [] } as never);
    const proxy = StuffApi.createSync(() => new FloorLogic());
    const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]! as unknown as {
      countVote(body: Body, house: unknown, record: ElectionRecord, vote: number, atS: number): Promise<void>;
    };
    const record: ElectionRecord = {
      house: 'members',
      n: 1,
      events: [{ kind: 'vote-opened', vote: 3, atS: 5, closesAtS: 9, candidates: [WREN] }],
      wipedWithAccounts: true,
    };
    await raw.countVote(body, body.getHouses()[0], record, 3, 9);
    expect(seated).not.toHaveBeenCalled();
    expect(appended).toContainEqual({ kind: 'seated', subject: WREN, atS: 9, vote: 3 });
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({
      officeKey: '/world/testbed/assembly:members',
      holderPlayerId: 'wren-1',
      line: 'The Testbed Assembly elected Wren as its Chair.',
    });
    expect(worded).toEqual([
      ['office-ticker-elected', { body: 'Testbed Assembly', name: 'Wren', office: 'Chair of the Testbed Assembly', seat: 'Chair' }],
    ]);
  });
});
