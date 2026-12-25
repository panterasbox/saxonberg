/**
 * `mod inspect` and screening (privacy-holes W3; D12, D13):
 *
 *   - a constable inspecting a home reads it by `read`, `list`,
 *     `foldersUnder` and `pagesOf`; a stranger and the `/home` root's
 *     holder never do;
 *   - the read ends at its time, at a lift and at the court's lift;
 *   - an absent member's home is inspected (the account record answers
 *     whose it is) and they are told at their next sign-in;
 *   - no cause, a venue seat and a non-moderator are refused; the backstop
 *     clamps;
 *   - the public read carries no subject, cause or key; every enforcement
 *     switch passes an inspection through;
 *   - a filtered save into a home lands and flags once, a second does not
 *     while the first is open, a clean save and a machine filing flag
 *     nothing;
 *   - the view binds the sheet, and the answer, the notice, the log line
 *     and the queue line are the requirements' words, by their rows.
 *
 * ⚠ Paths are synthetic (`/test/**`, `/home/<key>`): a kernel test must not
 * name shipped content (`lint:test-content`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { Idea } from '../../lib/stuff/Idea';
import { EmployedMixin } from '../../lib/employment/Employed';
import Organization from '../../platform/idea/Organization';
import { StuffApi } from '../stuff';
import { AppApi } from '../app';
import { AccessApi } from '../access';
import { CompactApi } from '../compact';
import { CourtApi } from '../court';
import { DiagnosticApi } from '../diagnostics';
import { DocumentApi } from '../document';
import { EmploymentApi } from '../employment';
import { ParcelApi } from '../parcel';
import { PlayerApi } from '../player';
import { ProvenanceApi } from '../provenance';
import { MessageApi } from '../message';
import { CommandApi } from '../command';
import { CommandLineApi } from '../command-line';
import { TestHarnessApi } from '../test-harness';
import { ExecutionContextApi } from '../execution-context';
import { ModerationApi, type ActDone, type ModerationSubject } from '../moderation';
import { Mml } from '../mml';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { findDocuments, applyFindOptions } from '../../lib/document/__tests__/document-query';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { CitizenMixin } from '../../lib/governance/Citizen';
import { VocalMixin } from '../../lib/message/Vocal';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { NamedMixin } from '../../lib/description/Named';
import { ModerationNode } from '../../lib/moderation/ModerationNode';
import { CommandDefinition } from '../../lib/command/CommandDefinition';
import type { CommandGiver } from '../../lib/command/CommandGiver';
import type { User } from '../../lib/identity/User';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Place from '../../lib/stuff/Place';
import type Interactive from '../../platform/idea/Interactive';
import Login from '../../platform/idea/Login';
import ReasonCatalogue from '../../platform/idea/catalogue/ReasonCatalogue';
import { CourtLogic } from '../../platform/idea/api/CourtLogic';
import { ContractLogic } from '../../platform/idea/api/ContractLogic';
import { StreamLogic } from '../../platform/idea/api/StreamLogic';
import ModInspectController from '../../platform/idea/cmd/system/mod/ModInspectController';
import ModQueueController from '../../platform/idea/cmd/system/mod/ModQueueController';
import ConductLogController from '../../platform/idea/cmd/system/conduct/ConductLogController';

const REALM_ORG = '/test/idea/constabulary';
const VENUE_ORG = '/test/idea/venue';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const HOME = '/home/wren-1';

/** A seat holder: employed, and a moderated body. */
class Person extends EmployedMixin(CitizenMixin(Idea)) {
  static _mixinName = 'InspectPerson';
}

/** The member: a moderated body of account `wren`, character `wren-1`. */
class Member extends CitizenMixin(VocalMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {
  static _mixinName = 'InspectMember';
  public getUser(): User | undefined {
    return { _id: 'wren' } as unknown as User;
  }
  public getPlayerId(): string {
    return 'wren-1';
  }
}

/* ─── an in-memory store: documents by the store's own query fake, the rest by a small matcher ─── */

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

function at(doc: Doc, key: string): unknown {
  return key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), doc);
}

function matches(doc: Doc, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    const got = at(doc, k);
    if (v && typeof v === 'object' && '$in' in (v as object)) return (v as { $in: unknown[] }).$in.includes(got);
    if (v && typeof v === 'object' && '$lt' in (v as object)) return typeof got === 'number' && got < (v as { $lt: number }).$lt;
    if (v && typeof v === 'object' && '$regex' in (v as object)) {
      const r = v as { $regex: string; $options?: string };
      return typeof got === 'string' && new RegExp(r.$regex, r.$options).test(got);
    }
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
    async (collection: string, query: Record<string, unknown>, options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number }) =>
      collection === 'documents'
        ? findDocuments(col(collection), query, options)
        : applyFindOptions(col(collection).filter((d) => matches(d, query)).map((r) => ({ ...r })), options),
  );
  const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the shipped rows, worded as the game words them ─── */

/** Where a reason's row sits under `reasons/` — its subsystem folder (row-folders W3), found by its word. */
function reasonRel(code: string): string {
  const root = fileURLToPath(new URL(`../../../../../content/platform/content/reasons/`, import.meta.url));
  const hit = (readdirSync(root, { recursive: true }) as string[]).find((f) => f === `${code}.yaml` || f.endsWith(`/${code}.yaml`));
  if (!hit) throw new Error(`no reason row for ${code}`);
  return hit.slice(0, -5);
}


function wordRow(code: string, facts: Readonly<Record<string, unknown>>): { line: Mml; topic: string } | null {
  const file = fileURLToPath(new URL(`../../../../../content/platform/content/reasons/${reasonRel(code)}.yaml`, import.meta.url));
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${reasonRel(code)}`);
  expect(row.mismatch(facts)).toBeNull();
  return { line: row.say(facts), topic: row.getTopic() };
}

const flat = (m: unknown): string => Mml.flatten(String(m)).trim();

/* ─── the world ─── */

let founder: Person;
let constable: Person;
let nobody: Person;
let rootHolder: Person;
let bouncer: Person;
let member: Member;
let signedIn: boolean;
let filterDir: string;

const GRANT = { acts: ['delete', 'mute', 'eject', 'ban', 'inspect'], levels: ['character', 'account', 'network'] };
const wren: ModerationSubject = { key: 'account:wren', playerId: 'wren-1', name: 'Wren' };
const CAUSE = 'reported: a page of threats filed in their home';

function standUp(): void {
  const org = makeStuffAtPath(() => new Organization(), REALM_ORG);
  org.appointingAuthority = { kind: 'office', office: 'high-constable' };
  org.positions = [
    { key: 'high-constable', label: 'holding the realm', noun: 'High Constable', wageRate: 0, exOfficio: true, moderates: GRANT as never },
    { key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, reportsTo: 'high-constable', moderates: GRANT as never },
  ];
  const venue = makeStuffAtPath(() => new Organization(), VENUE_ORG);
  venue.appointingAuthority = { kind: 'entity', path: '/test/agent/owner' };
  venue.positions = [
    { key: 'bouncer', label: 'on the door', noun: 'bouncer', wageRate: 0, moderates: { acts: ['eject', 'inspect'], levels: [] } as never },
  ];
  founder = makeStuffAtPath(() => new Person(), '/test/agent/founder');
  constable = makeStuffAtPath(() => new Person(), '/test/agent/constable');
  nobody = makeStuffAtPath(() => new Person(), '/test/agent/nobody');
  rootHolder = makeStuffAtPath(() => new Person(), '/test/agent/executive');
  bouncer = makeStuffAtPath(() => new Person(), '/test/agent/bouncer');
  (constable as unknown as { employments: unknown[] }).employments = [
    { organizationPath: REALM_ORG, positionKey: 'constable', status: 'off-shift', hiredAt: 0 },
  ];
  (bouncer as unknown as { employments: unknown[] }).employments = [
    { organizationPath: VENUE_ORG, positionKey: 'bouncer', status: 'off-shift', hiredAt: 0 },
  ];
  member = makeStuffAtPath(() => new Member(), '/platform/agent/Avatar/wren-1');
  member.setName('Wren');
}

/** The store's rows: the account record and two papers in Wren's home. */
function seedRows(): void {
  // The account record: whose character `wren-1` is — what an absent member's home is resolved by (D60).
  col('users').push({ _id: 'wren', playerIds: ['wren-1'] });
  col('documents').push(
    { _id: 'd1', path: `${HOME}/papers/page-3`, kind: 'instrument', owner: HOME, data: { face: 'A page of threats', history: [] } },
    { _id: 'd2', path: `${HOME}/notes/plan`, kind: 'msh', owner: HOME, data: { source: 'say hi' } },
  );
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

function asCourt<T>(fn: () => Promise<T>): Promise<T> {
  const court = makeStuff(() => new CourtLogic());
  return ExecutionContextApi.runRoot(court, 'test', fn, { acting: { actor: founder } });
}

/** The acts in force on Wren's account, asked as the only caller the read admits: their own body. */
function sanctions(): ReturnType<typeof ModerationApi.activeSanctions> {
  return ExecutionContextApi.runRoot(member, 'test', () => ModerationApi.activeSanctions(wren.key), { acting: { actor: member } });
}

const inspect = (by: Stuff, extra: Record<string, unknown> = {}) =>
  as(by, () => ModerationApi.act({ act: 'inspect', subject: wren, note: CAUSE, ...extra }));

async function reads(by: Stuff): Promise<boolean> {
  return as(by, async () => {
    try {
      return (await DocumentApi.read(`${HOME}/papers/page-3`)) !== null;
    } catch (err) {
      if (err instanceof Refusal && err.reason === 'document-read-denied') return false;
      throw err;
    }
  });
}

beforeEach(async () => {
  installStore();
  standUp();
  seedRows();
  signedIn = false;
  filterDir = mkdtempSync(join(tmpdir(), 'inspect-filter-'));
  writeFileSync(join(filterDir, 'words.txt'), 'zorp\nblicket\n');
  process.env.HOST_FILTER_FILE = join(filterDir, 'words.txt');
  AccessApi._resetRegistryRefForReload();
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === 'moderation.realmOrganization' ? REALM_ORG : undefined) as never);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s, key) => s === founder && key === 'high-constable');
  vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (s) => s === founder);
  vi.spyOn(EmploymentApi, 'organizationLabel').mockImplementation((org) =>
    org.getTemplatePath() === REALM_ORG ? 'the Constabulary' : 'the venue',
  );
  // The venue holds a hall — nowhere near a home.
  vi.spyOn(ParcelApi, 'extentsOwnedBy').mockResolvedValue(['/test/place/hall']);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) =>
    signedIn && id === 'wren-1' ? member : undefined) as never);
  vi.spyOn(PlayerApi, 'avatarsOfUser').mockImplementation(((id: string) => (signedIn && id === 'wren' ? [member] : [])) as never);
  vi.spyOn(PlayerApi, 'findAvatarByName').mockImplementation(((n: string) =>
    signedIn && n.toLowerCase() === 'wren' ? member : undefined) as never);
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id) => (id === 'wren-1' ? 'Wren' : null));
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => wordRow(code, facts));
  vi.spyOn(CourtApi, 'amendRefusal').mockResolvedValue(null);
  vi.spyOn(CourtApi, 'reversalRates').mockResolvedValue([]);
  // Writing inside a home stays title-based (the owner's ruling): the write gate admits, and is not this test's subject.
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined as never);
  await ModerationApi.setClockOffsetForTest(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  delete process.env.HOST_FILTER_FILE;
  rmSync(filterDir, { recursive: true, force: true });
});

/* ───────────────────────── the read it opens ───────────────────────── */

describe('the read an inspection opens (D3, D12)', () => {
  it('⭐ a constable inspecting the home reads it by read, list, foldersUnder and pagesOf', async () => {
    expect(await reads(constable)).toBe(false);
    const done = (await inspect(constable)) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.node).toBe(`place:${HOME}`);
    expect(await reads(constable)).toBe(true);
    await as(constable, async () => {
      expect((await DocumentApi.list(HOME)).map((d) => d.getPath()).sort()).toEqual([`${HOME}/notes/plan`, `${HOME}/papers/page-3`]);
      expect(await DocumentApi.foldersUnder(HOME)).toEqual(expect.arrayContaining([`${HOME}/notes`, `${HOME}/papers`]));
      expect((await DocumentApi.pagesOf(`${HOME}/papers/page-3`))?.pages[0]).toBe('A page of threats');
    });
    // The head of the organization reads it too: it was opened to the Constabulary.
    expect(await reads(founder)).toBe(true);
  });

  it('⛔ a stranger and the /home root\'s holder never read it, inspection or not', async () => {
    vi.mocked(AccessApi.canAtPath).mockImplementation(async () => ExecutionContextApi.getActor() === rootHolder);
    await inspect(constable);
    expect(await reads(nobody)).toBe(false);
    expect(await reads(rootHolder)).toBe(false);
    await expect(as(rootHolder, () => DocumentApi.list(HOME))).rejects.toMatchObject({ reason: 'document-read-denied' });
  });

  it('a venue seat granted inspect does not reach a home', async () => {
    expect(await inspect(bouncer)).toMatchObject({ reason: 'moderation-out-of-reach', facts: { act: 'inspect', where: 'a home' } });
    expect(await reads(bouncer)).toBe(false);
  });

  it('the read ends at its time — nothing to clear', async () => {
    await inspect(constable, { duration: '1h' });
    expect(await reads(constable)).toBe(true);
    await ModerationApi.setClockOffsetForTest(61 * MIN);
    expect(await reads(constable)).toBe(false);
  });

  it('the read ends at a lift — `mod inspect --entry <#> --lift`', async () => {
    const done = (await inspect(constable)) as ActDone;
    expect(await reads(constable)).toBe(true);
    expect(await as(constable, () => ModerationApi.amend(done.entry, { lift: true }))).toMatchObject({ ok: true });
    expect(await reads(constable)).toBe(false);
  });

  it('the read ends at the court\'s lift', async () => {
    const done = (await inspect(constable)) as ActDone;
    await asCourt(() =>
      ModerationApi.enterCourt(done.entry, { case: 1, court: '/compact', outcome: 'lifted', by: null, change: { lift: true } }),
    );
    expect(await reads(constable)).toBe(false);
  });

  it('⭐ an absent member\'s home is inspected — the account record says whose it is (D60)', async () => {
    signedIn = false;
    const done = (await inspect(constable)) as ActDone;
    expect(done.told).toBe(false);
    // A fresh process: the live cache knows nothing until the read warms it.
    StuffApi.clearAll();
    standUp();
    expect(await reads(constable)).toBe(true);
  });
});

/* ───────────────────────── who may, and how long ───────────────────────── */

describe('the act — who may, the cause, the length', () => {
  it('no cause is refused with the sheet\'s line', async () => {
    const r = await as(constable, () => ModerationApi.act({ act: 'inspect', subject: wren }));
    expect(r).toMatchObject({ reason: 'moderation-inspect-needs-cause', facts: { name: 'Wren' } });
    expect(flat(wordRow('moderation-inspect-needs-cause', { name: 'Wren' })!.line)).toBe('Say why: mod inspect Wren "<cause>".');
    expect(col('moderation_events')).toHaveLength(0);
  });

  it('a non-moderator is refused as `mod mute` refuses them', async () => {
    expect(await inspect(nobody)).toMatchObject({ reason: 'moderation-not-seated', facts: { act: 'inspect' } });
  });

  it('not proposable: `--propose` is refused', async () => {
    expect(await inspect(constable, { propose: '30d' })).toMatchObject({ reason: 'moderation-flags-conflict' });
  });

  it('the default length is a day (`moderation.default.inspect`); the backstop clamps a longer hold', async () => {
    const one = (await inspect(constable)) as ActDone;
    expect(one.until! - ModerationApi.now()).toBeGreaterThan(DAY - MIN);
    expect(one.until! - ModerationApi.now()).toBeLessThanOrEqual(DAY);
    expect(one.length).toBe('1 day');
    const long = (await inspect(constable, { duration: '3w' })) as ActDone;
    expect(long.class).toBe('hold');
    expect(long.clamped).toBe(true);
    expect(long.length).toBe('2 weeks');
  });

  it('⭐ the public read carries no subject, no cause and no key', async () => {
    await inspect(constable);
    const rows = await ModerationApi.history('public');
    expect(rows).toHaveLength(1);
    const text = JSON.stringify(rows);
    expect(text).not.toContain('wren');
    expect(text).not.toContain('Wren');
    expect(text).not.toContain(CAUSE);
    expect(rows[0]!.line).toBe('the Constabulary opened a home to inspection, uncited for 1 day');
    // The record keeps the cause — as the row's note, never projected.
    expect(col('moderation_events')[0]).toMatchObject({ note: CAUSE, node: `place:${HOME}`, seat: { label: 'the Constabulary' } });
  });

  it('the court reads it as a hold, worded "inspection of a home"', () => {
    const proto = CourtLogic.prototype as unknown as {
      isHold(a: string): boolean;
      actWords(a: string, w: string): string;
      actNoun(a: string, w: string): string;
    };
    expect(proto.isHold.call(null, 'inspect')).toBe(true);
    expect(proto.actWords.call(null, 'inspect', 'a home')).toBe('inspection of a home');
    expect(proto.actNoun.call(null, 'inspect', 'a home')).toBe('inspection of a home');
  });
});

/* ───────────────────────── the member ───────────────────────── */

describe('the member is told', () => {
  it('⭐ at once when signed in, with the cause, the end and the contest line', async () => {
    signedIn = true;
    const said: string[] = [];
    const chain = { topic: () => chain, toSelf: (m: unknown) => (said.push(flat(m)), chain), toPeers: () => chain, send: () => undefined };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
    const done = (await inspect(constable)) as ActDone;
    expect(done.told).toBe(true);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(
      new RegExp(
        `^The Constabulary has opened your home to inspect it, until tomorrow \\d\\d:\\d\\d, because: "${CAUSE}"\\. ` +
          `Entry ${done.entry}\\. You may contest it: court contest --entry ${done.entry} <your statement>\\.$`,
      ),
    );
  });

  it('⭐ signed out: told at their next sign-in (owedNotices)', async () => {
    const done = (await inspect(constable)) as ActDone;
    expect(done.told).toBe(false);
    signedIn = true;
    await ExecutionContextApi.runRoot(member, 'test', () => ModerationApi.warm(wren.key), { acting: { actor: member } });
    const owed = await member.owedNotices();
    expect(owed).toHaveLength(1);
    expect(flat(owed[0])).toContain(`because: "${CAUSE}". Entry ${done.entry}.`);
    const notice = sanctions()[0]!.noticeFor(ModerationApi.now());
    expect(notice.reason).toBe('moderation-inspected');
    expect(notice.facts).toMatchObject({ seat: 'the Constabulary', cause: CAUSE, entry: done.entry });
  });
});

/* ───────────────────────── it restricts nothing ───────────────────────── */

describe('every enforcement switch passes an inspection through (Risk 10)', () => {
  beforeEach(async () => {
    signedIn = true;
    await inspect(constable);
    await ExecutionContextApi.runRoot(member, 'test', () => ModerationApi.warm(wren.key), { acting: { actor: member } });
    expect(sanctions().map((s) => s.act())).toEqual(['inspect']);
  });

  it('a line: speech anywhere is admitted', () => {
    expect(
      member.expressionRefusal({ kind: 'speech', node: new ModerationNode('realm'), where: 'here', text: 'hi', freeSlots: [], private: false }),
    ).toBeNull();
    expect(
      member.expressionRefusal({ kind: 'speech', node: new ModerationNode(`place:${HOME}`), where: 'home', text: 'hi', freeSlots: [], private: false }),
    ).toBeNull();
  });

  it('the door: the account and the character come in', async () => {
    const interactive = { getUser: () => ({ _id: 'wren' }) } as unknown as Interactive;
    const login = makeStuff(() => new Login(interactive));
    const run = (playerId: string | null) =>
      ExecutionContextApi.runRoot(login, 'test', () => login.entryRefusal(playerId), { acting: { system: 'test' } });
    expect(await run(null)).toBeNull();
    expect(await run('wren-1')).toBeNull();
  });

  it('the place ban: standing at home is not barred', async () => {
    const before = col('moderation_events').length;
    await ExecutionContextApi.runRoot(member, 'test', () => ModerationApi.enforcePlaceBan(member.stuffId), { acting: { actor: member } });
    expect(col('moderation_events')).toHaveLength(before);
  });

  it('the relay: a linked chatter\'s relayed line is admitted', async () => {
    const stream = makeStuff(() => new StreamLogic());
    const refused = await ExecutionContextApi.runRoot(
      stream,
      'test',
      () =>
        ModerationApi.admitExternal({
          service: 'twitch',
          externalId: '1',
          login: 'wren',
          display: 'Wren',
          subjectKey: wren.key,
          node: 'relay:twitch:chan',
          where: "the stream's chat",
          text: 'hello',
        }),
      { acting: { system: 'test' } },
    );
    expect(refused).toBeNull();
  });

  it('Twitch is never offered for an inspection', async () => {
    expect(await as(constable, () => ModerationApi.twitchOffer({ act: 'inspect', subject: wren, note: CAUSE }))).toBeNull();
  });
});

/* ───────────────────────── screening (D13) ───────────────────────── */

describe('screening a save into a home', () => {
  const save = (path: string, text: string) => as(member, () => DocumentApi.save(path, 'msh', { source: text }));
  const flags = () => col('moderation_events').filter((r) => r.kind === 'flag');

  it('⭐ a filtered save lands and flags the home once; a second while it is open flags nothing', async () => {
    await save(`${HOME}/notes/one`, 'say zorp');
    expect(col('documents').some((d) => d.path === `${HOME}/notes/one`)).toBe(true);
    expect(flags()).toHaveLength(1);
    expect(flags()[0]).toMatchObject({
      subjectKey: wren.key,
      playerId: 'wren-1',
      node: `place:${HOME}`,
      seat: { automod: 'host-filter' },
      note: "the host's filter matched a document written into their home",
    });
    // The words are never kept on the flag.
    expect(JSON.stringify(flags()[0])).not.toContain('zorp');
    await save(`${HOME}/notes/two`, 'blicket again');
    expect(col('documents').some((d) => d.path === `${HOME}/notes/two`)).toBe(true);
    expect(flags()).toHaveLength(1);
  });

  it('once the flag is answered, the next filtered save flags again', async () => {
    await save(`${HOME}/notes/one`, 'say zorp');
    const flag = flags()[0]!;
    await as(constable, () => ModerationApi.resolve(flag.n as number, 'dismiss'));
    await save(`${HOME}/notes/two`, 'zorp');
    expect(flags()).toHaveLength(2);
  });

  it('a clean save flags nothing; a save outside a home flags nothing', async () => {
    await save(`${HOME}/notes/one`, 'say hello');
    await as(member, () => DocumentApi.save('/test/notes/other', 'msh', { source: 'zorp' }));
    expect(flags()).toHaveLength(0);
  });

  it('a filtered paper filed by the machine flags nothing', async () => {
    const contracts = makeStuff(() => new ContractLogic());
    await ExecutionContextApi.runRoot(
      contracts,
      'test',
      () => DocumentApi.saveInstrument('/platform/agent/Avatar/wren-1', `${HOME}/papers/note`, { face: 'zorp', history: [] }),
      { acting: { system: 'test' } },
    );
    expect(col('documents').some((d) => d.path === `${HOME}/papers/note`)).toBe(true);
    expect(flags()).toHaveLength(0);
  });

  it('⭐ a flag that cannot be filed is recorded naming neither the home nor the document (D99)', async () => {
    vi.spyOn(ModerationApi, 'flagHomeWrite').mockRejectedValue(new Error(`the home wren-1 at ${HOME} is gone`));
    const recorded = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    await save(`${HOME}/notes/secret-plans`, 'say zorp');
    expect(col('documents').some((d) => d.path === `${HOME}/notes/secret-plans`)).toBe(true);
    expect(recorded).toHaveBeenCalledTimes(1);
    const told = JSON.stringify(recorded.mock.calls[0]![0]);
    expect(told).toMatch(/screening could not flag a home after a save \(Error\)/);
    for (const leak of ['wren-1', HOME, 'secret-plans', 'is gone']) expect(told).not.toContain(leak);
  });

  it('⛔ only the store\'s write may file a screening flag', async () => {
    await expect(as(member, async () => ModerationApi.flagHomeWrite('wren-1'))).rejects.toThrow();
  });
});

/* ───────────────────────── the command, the log, the queue ───────────────────────── */

function view(file: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    readFileSync(fileURLToPath(new URL(`../../../../../content/platform/content/platform/cmd/system/${file}`, import.meta.url)), 'utf8'),
    file,
  );
}

function bind(def: CommandDefinition, text: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  const r = CommandApi.assemble(parsed, def, { commandGiver: {} as Stuff & CommandGiver, location: {} as Place });
  if (!('model' in r)) throw new Error(`bind failed: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

/** The controllers this test runs: input and output only, over the model. */
interface Runnable {
  execute(model: never, ctx: never): Promise<void>;
}

async function run(def: CommandDefinition, make: () => Stuff, giver: Stuff, text: string): Promise<string> {
  const model = bind(def, text);
  const ctx = CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: null,
    commandText: text,
    executionId: 'x',
    commandId: 'x',
    verb: text.split(' ')[0]!,
    command: def,
  });
  const said: string[] = [];
  // Only what the giver is told; a notice to the member goes elsewhere.
  const chain = { topic: () => chain, toSelf: (m: unknown) => (said.push(flat(m)), chain), toPeers: () => chain, send: () => undefined };
  const quiet = { topic: () => quiet, toSelf: () => quiet, toPeers: () => quiet, send: () => undefined };
  vi.spyOn(MessageApi, 'scene').mockImplementation(((who: unknown) => (who === giver ? chain : quiet)) as never);
  const controller = makeStuff(make) as unknown as Runnable;
  await TestHarnessApi.actAs(giver, () => controller.execute(model as never, ctx as never));
  const refused = ctx.getNotes().find((n) => n.kind === 'refused') as { reason?: string; facts?: Record<string, unknown> } | undefined;
  if (refused) return flat(wordRow(refused.reason!, refused.facts ?? {})!.line);
  return said.join('\n');
}

describe('the sheet, in the requirements\' words', () => {
  const mod = view('mod.yaml');
  const conduct = view('conduct.yaml');

  it('the view binds who, a quoted cause and the options', () => {
    expect(bind(mod, `mod inspect Wren "${CAUSE}" --report 12`)).toMatchObject({
      subcommand: 'inspect',
      who: 'Wren',
      cause: CAUSE,
      report: '12',
    });
    expect(bind(mod, 'mod inspect --entry 41 --lift')).toMatchObject({ subcommand: 'inspect', entry: '41', lift: true });
    expect(bind(mod, 'mod inspect Wren "x" --for 2h --rule 3')).toMatchObject({ duration: '2h', rule: '3' });
  });

  it('⭐ the opened line, then "has been told" — or "at their next sign-in"', async () => {
    signedIn = true;
    const out = await run(mod, () => new ModInspectController(), constable, `mod inspect Wren "${CAUSE}"`);
    expect(out).toMatch(new RegExp(`^Opened Wren's home to the Constabulary for 1 day: "${CAUSE}"\\. Entry \\d+\\.\\nWren has been told\\.$`));
    // Signed out: the name resolves off the stored record, and the member is owed the notice.
    signedIn = false;
    col('holder_snapshots').push({ scope: '/platform/agent/Avatar/wren-1', state: { NamedMixin: { fields: { name: 'Wren' } } } });
    const away = await run(mod, () => new ModInspectController(), constable, `mod inspect Wren "${CAUSE}"`);
    expect(away).toMatch(/^Opened Wren's home to the Constabulary for 1 day: .*\nWren will be told at their next sign-in\.$/);
  });

  it('no cause: "Say why"', async () => {
    signedIn = true;
    expect(await run(mod, () => new ModInspectController(), constable, 'mod inspect Wren')).toBe('Say why: mod inspect Wren "<cause>".');
  });

  it('⭐ the public log\'s line', async () => {
    const done = (await inspect(constable)) as ActDone;
    const out = await run(conduct, () => new ConductLogController(), nobody, 'conduct log');
    expect(out).toMatch(new RegExp(`^#${done.entry} · \\d{1,2} [A-Z][a-z]{2} · the Constabulary opened a home to inspection, uncited for 1 day$`, 'm'));
  });

  it('⭐ the queue\'s line for a screening flag', async () => {
    await as(member, () => DocumentApi.save(`${HOME}/notes/one`, 'msh', { source: 'zorp' }));
    const flag = col('moderation_events').find((r) => r.kind === 'flag')!;
    const out = await run(mod, () => new ModQueueController(), constable, 'mod queue');
    expect(out).toMatch(
      new RegExp(`^#${flag.n} · \\d\\d:\\d\\d · flag · about a home \\(Wren's\\) · the host filter · no rule cited$`, 'm'),
    );
  });
});

/* ───────────────────────── a path nobody holds ───────────────────────── */

describe('`title readers /` is refused, never thrown (W3)', () => {
  it('the root of the tree is nobody\'s to set', async () => {
    const answer = await as(member, () => AccessApi.setReaders('/', { mode: 'private' }));
    expect(answer).toMatchObject({ reason: 'title-not-held', facts: { path: '/' } });
  });
});
