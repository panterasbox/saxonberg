/**
 * ⭐⭐ The floor's `/finalize` audit (2026-12-13), each finding pinned by a
 * test that failed before its fix (bodies plan D213–D220):
 *
 * - #1 (D213, D214) — an office seat only in the body its office row names
 *   (`electedIn`), asked when the floor reads the body and again at the
 *   seating; the livestream crawl only for a body of the Compact's;
 * - #2, #3 (D215) — a bill's target asked at filing, never read off the
 *   author's draft: the law it amends found again (under the body's laws,
 *   one the author may read), a new law's place refused while a law is
 *   there; an enactment never recorded that cannot land;
 * - #7 (D217) — `sign`/`veto` ask the window against the clock;
 * - #10 (D218) — an author off a body's readers is told nothing of it;
 * - #8 (D219) — `SubjectApi.subjectAt` / `audienceOf` gated to their callers.
 *
 * White-box over the raw logic (`ProxyApi.RAW_TARGET`, the sanctioned seam),
 * as `FloorBodies.fixture.test.ts` is.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { FloorLogic } from '../FloorLogic';
import BodyCatalogue from '../../catalogue/BodyCatalogue';
import OfficeCatalogue from '../../catalogue/OfficeCatalogue';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { AccessApi } from '../../../../api/access';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { CompactApi } from '../../../../api/compact';
import { ParcelApi } from '../../../../api/parcel';
import { SubjectApi } from '../../../../api/subject';
import { SocialApi } from '../../../../api/social';
import { VoteApi } from '../../../../api/vote';
import { SubjectLogic } from '../SubjectLogic';
import { Office } from '../../../../lib/governance/Office';
import { Body } from '../../../../lib/governance/Body';
import { BillLedger, type BillRecord } from '../../../../lib/governance/BillLedger';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';

const FIXTURE_FILE = fileURLToPath(new URL('../../../../../../../content/test-fixtures/elsewhere/world/documents/testbed/assembly.body.yaml', import.meta.url));
const ASSEMBLY = '/world/testbed/assembly';
const RULES = `${ASSEMBLY}/rules`;
const AVATAR = '/platform/agent/Avatar/';
const WREN = `${AVATAR}wren-1`;

const parser = (): BodyCatalogue => makeStuff(() => new BodyCatalogue());

function fixtureData(): Record<string, unknown> {
  const { path: _p, ...data } = parseYaml(readFileSync(FIXTURE_FILE, 'utf8')) as Record<string, unknown>;
  return data;
}

/** The fixture body, parsed as the installer parses it — `patch` over its declaration. */
function fixture(patch: Record<string, unknown> = {}, path = ASSEMBLY): Body {
  return parser().parse({ ...fixtureData(), ...patch }, path);
}

/** A house seating the Capital House's Speaker — what a rogue body declares. */
const SPEAKER_HOUSE = { key: 'members', roll: { stock: 'capital' }, counts: 'votes-act/4.4', seat: { office: 'speaker-capital-house', title: 'Speaker' } };

const speaker = (electedIn: string | null) =>
  new Office('speaker-capital-house', 'Speaker of the Capital House', 'legislative', 'constituted', [], 'constitution/III.5', [], electedIn);

/** The raw logic, each method run in a frame rooted at its own proxy (as the facade's call runs it). */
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

const proto = (): Record<string, unknown> => FloorLogic.prototype as unknown as Record<string, unknown>;

/** Wren, a member of `body`, acting in it — every read of the record faked. */
function rigMember(body: Body): void {
  vi.spyOn(proto() as never, 'member' as never).mockImplementation((() => ({
    body: { getIdentityPath: () => WREN, getPlayerId: () => 'wren-1' },
    subject: WREN,
    home: '/home/wren-1',
    compact: true,
    playerIds: ['wren-1'],
    accountKey: 'account:wren',
  })) as never);
  vi.spyOn(proto() as never, 'body' as never).mockImplementation((async () => body) as never);
  vi.spyOn(proto() as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
  vi.spyOn(proto() as never, 'allBills' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto() as never, 'openBills' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto() as never, 'rollFor' as never).mockImplementation((async () => [{ accountKey: 'account:wren', subject: WREN, scalar: 1 }]) as never);
  vi.spyOn(proto() as never, 'numberSetting' as never).mockImplementation((() => 1) as never);
  vi.spyOn(proto() as never, 'arm' as never).mockImplementation((() => {}) as never);
  vi.spyOn(proto() as never, 'nextDeadline' as never).mockImplementation((async () => null) as never);
  vi.spyOn(proto() as never, 'nowS' as never).mockImplementation((() => 1000) as never);
}

/** The store as the floor reads it: documents by path, and which of them Wren may read. */
function rigStore(docs: Record<string, { kind: string; data?: Record<string, unknown> }>, unreadable: string[] = []) {
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const d = docs[path];
    return d === undefined ? null : ({ getPath: () => path, getKind: () => d.kind, getData: () => ({ ...(d.data ?? {}) }) } as unknown as StoredDocument);
  }) as never);
  vi.spyOn(AccessApi, 'mayRead').mockImplementation(async (path: string) => !unreadable.some((p) => path === p || path.startsWith(`${p}/`)));
  const filed: BillRecord[] = [];
  vi.spyOn(proto() as never, 'refile' as never).mockImplementation((async (_b: Body, bill: BillRecord) => {
    filed.push(bill);
  }) as never);
  // A new bill is numbered by the kept transport (paths D3): recorded the same way.
  vi.spyOn(DocumentApi, 'fileKept').mockImplementation((async (_kind: string, _parent: string, data: Record<string, unknown>) => {
    const n = filed.length + 1;
    filed.push({ ...(data as unknown as BillRecord), n });
    return { path: `${_parent}/bills/${String(n)}`, n };
  }) as never);
  vi.spyOn(SubjectApi, 'subjectAt').mockResolvedValue(null);
  vi.spyOn(SubjectApi, 'makeFor').mockResolvedValue(undefined as never);
  return filed;
}

const DRAFT = '/home/wren-1/bills/publish-tallies';

afterEach(() => {
  vi.restoreAllMocks();
  CompactApi._resetOfficeRegistryRefForReload();
});

describe('#1 — an office seat only in the body its office names (D213)', () => {
  it("the office row reads `electedIn`, and refuses it on an appointed seat or as anything but a path", () => {
    const offices = makeStuff(() => new OfficeCatalogue());
    const row = { name: 'Speaker of the Capital House', branch: 'legislative', origin: 'constituted', createdBy: 'constitution/III.5' };
    expect(offices.parse({ ...row, electedIn: '/compact/legislature' }, '/compact/offices/speaker-capital-house').getElectedIn()).toBe(
      '/compact/legislature',
    );
    expect(offices.parse(row, '/compact/offices/prime-minister').getElectedIn()).toBeNull();
    expect(() => offices.parse({ ...row, electedIn: 'legislature' }, '/compact/offices/x')).toThrow(/electedIn must name the path/);
    expect(() => offices.parse({ ...row, appointedBy: 'prime-minister', electedIn: '/compact/legislature' }, '/compact/offices/x')).toThrow(
      /an appointed office is elected in no body/,
    );
  });

  it('⭐⭐ the shipped Speakers are elected in the legislature, and nothing else is', () => {
    const dir = fileURLToPath(new URL('../../../../../../../content/platform/content/compact/offices/', import.meta.url));
    const offices = makeStuff(() => new OfficeCatalogue());
    for (const key of ['speaker-capital-house', 'speaker-labor-house', 'speaker-consumer-house', 'prime-minister', 'archivist']) {
      const data = parseYaml(readFileSync(`${dir}${key}.yaml`, 'utf8')) as Record<string, unknown>;
      const office = offices.parse(data, `/compact/offices/${key}`);
      expect(office.getElectedIn()).toBe(key.startsWith('speaker-') ? '/compact/legislature' : null);
    }
  });

  function bind(body: Body, office: Office | null): Promise<void> {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'player', templatePath: '/home/x-1' } as never);
    vi.spyOn(CompactApi, 'office').mockResolvedValue(office);
    const raw = (StuffApi.createSync(() => new FloorLogic()) as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]! as unknown as {
      bindTitle(body: Body): Promise<void>;
    };
    return raw.bindTitle(body);
  }

  it("⭐⭐ the audit: a body at /home/<x> seating the Capital House's Speaker is refused when the floor reads it", async () => {
    const rogue = fixture({ laws: '/home/x-1/gov/rules', houses: [SPEAKER_HOUSE] }, '/home/x-1/gov');
    await expect(bind(rogue, speaker('/compact/legislature'))).rejects.toThrow(/seats the office 'speaker-capital-house', which is elected in \/compact\/legislature/);
    await expect(bind(rogue, speaker(null))).rejects.toThrow(/is elected in no body/);
    await expect(bind(rogue, null)).rejects.toThrow(/does not exist/);
  });

  it('the body the office names binds', async () => {
    const legislature = fixture({ laws: '/compact/legislature/rules', houses: [SPEAKER_HOUSE] }, '/compact/legislature');
    await expect(bind(legislature, speaker('/compact/legislature'))).resolves.toBeUndefined();
  });

  // (The seating's second lock — `seatElected` throwing for an office elected
  // in another body — is structural since paths D9: every seat is the body's
  // own record, and an office's holder is read only from the body its ROW
  // names, so a body that names a Compact office seats nobody in it.)
});

describe('#1 — the crawl only for a body of the Compact (D214)', () => {
  it('a body off /compact declaring crawl: true is refused at parse; the Compact may', () => {
    expect(() => fixture({ crawl: true })).toThrow(/only a body of the Compact/);
    expect(fixture({ crawl: true, laws: '/compact/law' }, '/compact/legislature').crawls()).toBe(true);
  });

  it('⭐ a body posts its results on a feed of its own, and on no other (the inbox build, D20)', () => {
    expect(fixture({ resultsFeed: `${ASSEMBLY}/results` }).getResultsFeed()).toBe(`${ASSEMBLY}/results`);
    expect(fixture({}).getResultsFeed()).toBeNull();
    for (const elsewhere of ['/compact/legislature/floor-results', `${ASSEMBLY}-two/results`, ASSEMBLY, 7]) {
      expect(() => fixture({ resultsFeed: elsewhere })).toThrow(/under the body's own path/);
    }
  });

  it('a body built by hand off /compact does not crawl, whatever it says', () => {
    const data = fixture().toData();
    expect(new Body(ASSEMBLY, { ...data, crawl: true }).crawls()).toBe(false);
  });
});

describe('#2, #3 — the target is the body\'s to say, asked at filing (D215)', () => {
  const draft = (data: Record<string, unknown>) => ({ [DRAFT]: { kind: 'law', data: { title: 'Publish tallies', status: 'draft', ...data } } });

  it("⭐⭐ a draft edited to amend a paper outside the body's laws is no law — nothing is filed", async () => {
    const body = fixture();
    rigMember(body);
    const filed = rigStore({ ...draft({ amends: '/home/ash-1/diary', body: ASSEMBLY }), '/home/ash-1/diary': { kind: 'law' } });
    const answer = await logic().file('publish-tallies');
    expect(answer).toEqual({ ok: false, reason: 'floor-no-such-law', facts: { law: '/home/ash-1/diary' } });
    expect(filed).toEqual([]);
  });

  it("⭐⭐ a law under the body's laws the author may not read is no law — its text never reaches the bill's diff", async () => {
    const body = fixture();
    rigMember(body);
    const secret = `${RULES}/sealed/minutes`;
    const filed = rigStore({ ...draft({ amends: secret, body: ASSEMBLY }), [secret]: { kind: 'law' } }, [`${RULES}/sealed`]);
    expect(await logic().file('publish-tallies')).toMatchObject({ ok: false, reason: 'floor-no-such-law' });
    expect(filed).toEqual([]);
  });

  it('a paper of another kind under the laws is no law', async () => {
    const body = fixture();
    rigMember(body);
    rigStore({ ...draft({ amends: `${RULES}/notes`, body: ASSEMBLY }), [`${RULES}/notes`]: { kind: 'subject' } });
    expect(await logic().file('publish-tallies')).toMatchObject({ ok: false, reason: 'floor-no-such-law' });
  });

  it('an amendment of a law it may read files, its target that law', async () => {
    const body = fixture();
    rigMember(body);
    const filed = rigStore({ ...draft({ amends: `${RULES}/tallies`, body: ASSEMBLY }), [`${RULES}/tallies`]: { kind: 'law' } });
    expect(await logic().file('publish-tallies')).toMatchObject({ ok: true, reason: 'floor-filed' });
    expect(filed[0]).toMatchObject({ target: `${RULES}/tallies`, amends: `${RULES}/tallies` });
  });

  it('⭐ #3: a new law whose place is already a law is refused, naming the path', async () => {
    const body = fixture();
    rigMember(body);
    const filed = rigStore({ ...draft({ body: ASSEMBLY }), [`${RULES}/publish-tallies`]: { kind: 'law' } });
    expect(await logic().file('publish-tallies')).toEqual({
      ok: false,
      reason: 'floor-law-exists',
      facts: { path: `${RULES}/publish-tallies` },
    });
    expect(filed).toEqual([]);
  });

  it('a new law in an empty place files there', async () => {
    const body = fixture();
    rigMember(body);
    const filed = rigStore(draft({ body: ASSEMBLY }));
    const ans = await logic().file('publish-tallies');
    expect(ans).toMatchObject({ ok: true });
    expect(filed[0]).toMatchObject({ target: `${RULES}/publish-tallies` });
    expect(filed[0]).not.toHaveProperty('amends');
  });

  it("⭐ #2: an enactment that cannot land is never recorded — the target holds another kind", async () => {
    const body = fixture();
    const filed = rigStore({ [`${RULES}/tallies`]: { kind: 'subject' } });
    const enact = vi.spyOn(DocumentApi, 'enactLaw');
    const bill = { n: 1, title: 't', target: `${RULES}/tallies`, author: WREN, filedAtS: 0, versions: [], events: [] } as unknown as BillRecord;
    const raw = logic() as unknown as { append(body: Body, bill: BillRecord, events: unknown[]): Promise<unknown> };
    await expect(raw.append(body, bill, [{ kind: 'enacted', version: 1, atS: 5, how: 'passed' }])).rejects.toThrow(/which holds a subject/);
    await expect(
      raw.append(body, { ...bill, target: '/compact/law/standing-act' }, [{ kind: 'enacted', version: 1, atS: 5, how: 'passed' }]),
    ).rejects.toThrow(/outside its laws/);
    expect(filed).toEqual([]);
    expect(enact).not.toHaveBeenCalled();
  });
});

describe('#7 — sign and veto ask the window against the clock (D217)', () => {
  it('⭐ a bill the record still calls passed, its window ended by the clock: the window is closed', async () => {
    const body = fixture({ executive: { office: 'prime-minister', veto: true } });
    rigMember(body);
    vi.spyOn(proto() as never, 'windows' as never).mockImplementation((() => ({ vetoWindowS: 500 })) as never);
    vi.spyOn(proto() as never, 'whenFact' as never).mockImplementation(((atS: number) => `at ${atS}`) as never);
    vi.spyOn(CompactApi, 'office').mockResolvedValue({ getDisplayName: () => 'Prime Minister' } as never);
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(true);
    vi.spyOn(proto() as never, 'billTyped' as never).mockImplementation((async () => ({ n: 4, events: [] })) as never);
    vi.spyOn(BillLedger.prototype, 'stateAt').mockReturnValue({
      stage: 'passed',
      passedAtS: 400,
      onFloor: { version: { version: 2 }, second: { vote: 9 } },
      enacted: null,
    } as never);
    const append = vi.spyOn(proto() as never, 'append' as never);
    // passed at 400, a window of 500: open until 900 — the clock reads 1000.
    expect(await logic().sign('4')).toEqual({ ok: false, reason: 'floor-window-closed', facts: { n: 4, date: 'at 900' } });
    vi.spyOn(proto() as never, 'positionsFor' as never).mockImplementation((async () => []) as never);
    vi.spyOn(BillLedger.prototype, 'votes').mockReturnValue([]);
    vi.spyOn(VoteApi, 'everCast').mockResolvedValue(false);
    expect(await logic().veto('4', 'too late')).toEqual({ ok: false, reason: 'floor-window-closed', facts: { n: 4, date: 'at 900' } });
    expect(append).not.toHaveBeenCalled();
  });
});

describe('#10 — a bill\'s author is told, and a private body says only the number and what happened', () => {
  const bill = { n: 4, author: WREN } as BillRecord;
  const vetoed = { reason: 'floor-notice-vetoed', facts: { n: 4, reason: 'Too soon', executive: 'Prime Minister' } };
  const tell = async (mode: 'public' | 'private'): Promise<unknown> => {
    vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode } as never);
    const asked = vi.spyOn(AccessApi, 'mayReadAs');
    const filed = vi.spyOn(SocialApi, 'notice').mockResolvedValue(undefined);
    await (logic() as unknown as { tellAuthor(b: Body, r: BillRecord, n: unknown, at: number): Promise<void> }).tellAuthor(fixture(), bill, vetoed, 3);
    // Away or not, still a member or not: nobody has to be there to be asked.
    expect(asked).not.toHaveBeenCalled();
    expect(filed.mock.calls).toHaveLength(1);
    expect(filed.mock.calls[0]![0]).toBe(WREN);
    return filed.mock.calls[0]![1];
  };

  it('a body anybody may read says who and why', async () => {
    expect(await tell('public')).toEqual({ kind: '/platform/news/bills', ...vetoed, place: ASSEMBLY, opens: { runs: `bill 4 --in ${ASSEMBLY}` }, once: `${ASSEMBLY}/bills/4#3` });
  });

  it('⭐ a private one hands over the number alone: what is filed names no body, member or reason (B9)', async () => {
    expect(await tell('private')).toEqual({ kind: '/platform/news/bills', reason: 'floor-notice-vetoed', facts: { n: 4 }, once: `${ASSEMBLY}/bills/4#3` });
  });

  it('⭐ as the author signs in, each body holding a bill of theirs is brought up to now', async () => {
    vi.spyOn(DocumentApi, 'findByKey').mockResolvedValue([
      { getPath: () => `${ASSEMBLY}/bills/1` },
      { getPath: () => `${ASSEMBLY}/bills/2` },
    ] as never);
    vi.spyOn(proto() as never, 'body' as never).mockImplementation((async () => fixture()) as never);
    const reconcile = vi.spyOn(proto() as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
    await logic().settleBillsOf(WREN);
    expect(reconcile).toHaveBeenCalledTimes(1);
  });
});

describe('#8 — a subject read by its path is gated to its callers (D219)', () => {
  it("⭐ the floor asks it in its own frame — `chamber` reads the house's room (the drive found it read in the world's)", async () => {
    const body = fixture();
    rigMember(body);
    vi.spyOn(proto() as never, 'holderOfSeat' as never).mockImplementation((async () => null) as never);
    const room = vi.spyOn(SubjectLogic.prototype, 'subjectAt').mockResolvedValue({ getPath: () => `${ASSEMBLY}/members` } as never);
    vi.spyOn(SubjectApi, 'readersWord').mockResolvedValue('private');
    const raw = logic() as unknown as { chamberOf(body: Body, house: unknown, bills: BillRecord[]): Promise<{ room: unknown }> };
    const view = await raw.chamberOf(body, body.getHouses()[0], []);
    expect(view.room).toEqual({ path: `${ASSEMBLY}/members`, readers: 'private' });
    expect(room).toHaveBeenCalledWith(`${ASSEMBLY}/members`);
  });

  it("subjectAt and audienceOf refuse anyone else — they would name a private subject's title and readers", async () => {
    const stranger = makeStuff(() => new BodyCatalogue());
    const as = <T>(fn: () => Promise<T>): Promise<T> =>
      ExecutionContextApi.runRoot(stranger, 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
    await expect((async () => as(() => SubjectApi.subjectAt('/guild/moderators/floor')))()).rejects.toThrow(/denied/);
    await expect((async () => as(() => SubjectApi.audienceOf({} as never, [])))()).rejects.toThrow(/denied/);
  });
});
