/**
 * ⭐⭐ **The employer decides, and both sides are told** (hiring W3 — D1,
 * D4, D5, D7's `endedAt`).
 *
 * Two employers on one filing each see and decide only their own job (the
 * rows are the privacy, and the gate is live on the loaded organization);
 * an application with none of the reader's jobs reads as one that does not
 * exist; a decline's note reaches the applicant only when written; the
 * sign-in notices are told once and marked; `appoint` asks `requires`,
 * closes the waiting row, or writes a direct appointment's row; and the one
 * exit funnel stamps `endedAt` on quit, dismissal and vacating.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import Place from '../../stuff/Place';
import { EmployedMixin } from '../Employed';
import { NamedMixin } from '../../description/Named';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import OrganizationRow from '../../../platform/idea/Organization';
import BusinessEntity from '../../../platform/idea/Business';
import { StuffApi } from '../../../api/stuff';
import { VoteLogic } from '../../../platform/idea/api/VoteLogic';
import { EmploymentApi } from '../../../api/employment';
import { DocumentApi } from '../../../api/document';
import { CompactApi } from '../../../api/compact';
import { PlayerApi } from '../../../api/player';
import { MessageApi } from '../../../api/message';
import { ContainmentApi } from '../../../api/containment';
import { WorldClockApi } from '../../../api/worldclock';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { Document } from '../../persistence/Document';
import type { StoredDocument } from '../../document/StoredDocument';
import type { Stuff } from '../../stuff/Stuff';
import type { AnyActRefusal } from '../../craft/ActPlan';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { CommandApi } from '../../../api/command';
import { Mml } from '../../../api/mml';
import { installKeptFake, type KeptFake } from '../../document/__tests__/kept-fake';
import ReasonCatalogue from '../../../platform/idea/catalogue/ReasonCatalogue';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import HouseRosterController from '../../../platform/idea/cmd/banking/house/HouseRosterController';

class Person extends EmployedMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'HiringDecidePerson';
}
class Room extends ContainerMixin(Place) {
  static _mixinName = 'HiringDecideRoom';
}

const MARKET = '/test/place/market';
const SHOP = '/stuff/idea/Business/test-chandlery';
// A firm's row is its folder's `organization` row (W5), addressed by the folder (paths W6b, D24).
const OTHER = '/corpo/test-tannery/organization';
const GUILD = '/guild/test-guild';
const EMPLOYER = '/stuff/idea/Organization/test-constabulary';
const SHOP_HANDS = '/test/ads/shop-hands';
const MARKET_HANDS = '/test/ads/market-street-hands';
const SHOP_GUILD_AD = '/test/ads/moderators-guild';
const GUILD_AD = '/test/ads/guild';

/* ─── an in-memory store (the moderation suite's shape) ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;
const col = (c: string): Doc[] => {
  if (!store.has(c)) store.set(c, []);
  return store.get(c)!;
};
function matches(doc: Doc, query: Record<string, unknown>): boolean {
  // Mongo's semantics for the two shapes these reads use: equality, and
  // `null` matching a missing field.
  return Object.entries(query).every(([k, v]) => (v === null ? doc[k] == null : doc[k] === v));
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
    async (
      collection: string,
      query: Record<string, unknown>,
      options?: { sort?: Record<string, 1 | -1>; limit?: number },
    ) => {
      let rows = col(collection).filter((d) => matches(d, query));
      const sort = options?.sort;
      if (sort) {
        const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
        rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
      }
      if (options?.limit !== undefined) rows = rows.slice(0, options.limit);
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

const seat = (extra: Record<string, unknown>): Record<string, unknown> => ({
  label: 'working',
  wageRate: 4,
  headcount: 1,
  hiring: 'reviewed',
  ...extra,
});

const ADS: Record<string, Record<string, unknown>> = {
  [SHOP_HANDS]: {
    title: 'Shop hands',
    lines: ['The chandlery wants a hand and a porter.'],
    postedBy: SHOP,
    jobs: [
      { organization: SHOP, position: 'hand' },
      { organization: SHOP, position: 'porter' },
    ],
    questions: [{ ask: 'Why do you want the work?' }, { ask: 'Anything else we should know?', optional: true }],
  },
  [MARKET_HANDS]: {
    title: 'Market Street hands',
    postedBy: SHOP,
    jobs: [
      { organization: SHOP, position: 'runner' },
      { organization: OTHER, position: 'hand' },
    ],
    questions: [{ ask: 'Which days can you work?' }],
  },
  [SHOP_GUILD_AD]: {
    title: "Moderators' Guild",
    postedBy: SHOP,
    jobs: [{ organization: SHOP, position: 'porter' }],
  },
  [GUILD_AD]: {
    title: "Moderators' Guild",
    postedBy: GUILD,
    realm: 'ooc',
    jobs: [{ organization: GUILD, position: 'member' }],
    questions: [
      { ask: 'What would you like to do?', kind: 'any-of', choices: ['constable', 'the floor', 'the Post'] },
      { ask: 'Are you 18 or over?', kind: 'yes-no' },
      { ask: 'Off-platform handles (Twitch, Discord, YouTube)', optional: true },
    ],
  },
};

let market: Room;
let shop: BusinessEntity;
let other: BusinessEntity;
let guild: OrganizationRow;
let employer: OrganizationRow;
let iffy: Person;
let bea: Person;
let founder: Person;
let shopkeeper: Person;

function person(name: string, path: string): Person {
  const p = makeStuffAtPath(() => new Person(), path);
  p.setName(name);
  return p;
}

function standUp(): void {
  market = makeStuffAtPath(() => new Room(), MARKET);
  shop = makeStuffAtPath(() => new BusinessEntity(), SHOP);
  shop.setName('the testbed chandlery');
  shop.appointingAuthority = { kind: 'committee', parcel: '/test' } as never;
  shop.positions = [
    seat({ key: 'hand', noun: 'hand', ads: [SHOP_HANDS] }),
    seat({
      key: 'porter',
      noun: 'porter',
      ads: [SHOP_HANDS, SHOP_GUILD_AD],
      questions: [{ ask: 'Can you lift a full crate on your own?', kind: 'yes-no' }],
    }),
    seat({ key: 'runner', noun: 'runner', ads: [MARKET_HANDS] }),
  ] as never;
  shop.setOperatingLocations([MARKET]);
  other = makeStuffAtPath(() => new BusinessEntity(), OTHER);
  other.setName('the testbed tannery');
  other.appointingAuthority = { kind: 'office', office: 'minister-of-trade' } as never;
  other.positions = [seat({ key: 'hand', noun: 'hand', ads: [MARKET_HANDS] })] as never;
  guild = makeStuffAtPath(() => new OrganizationRow(), GUILD);
  guild.name = "the Moderators' Guild";
  guild.appointingAuthority = { kind: 'office', office: 'guild-master' } as never;
  guild.positions = [
    {
      key: 'member',
      label: 'a member',
      noun: 'member',
      wageRate: 0,
      membership: true,
      ads: [GUILD_AD],
      hiredBy: [{ organization: EMPLOYER, position: 'constable' }],
    },
  ] as never;
  employer = makeStuffAtPath(() => new OrganizationRow(), EMPLOYER);
  employer.name = 'the Constabulary';
  employer.appointingAuthority = { kind: 'office', office: 'high-constable' } as never;
  employer.positions = [
    {
      key: 'constable',
      label: 'keeping the peace',
      noun: 'constable',
      wageRate: 0,
      headcount: 5,
      hiring: 'members',
      requires: { member: GUILD },
    },
  ] as never;
  iffy = person('Iffy', '/platform/agent/Avatar/iffy');
  bea = person('Bea', '/platform/agent/Avatar/bea');
  founder = person('Bobalu', '/platform/agent/Avatar/founder');
  shopkeeper = person('Sam', '/platform/agent/Avatar/sam');
  ContainmentApi.move(iffy as never, market as never);
  ContainmentApi.move(bea as never, market as never);
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

const told: { to: Stuff; line: string }[] = [];

/** ⭐ A shipped reason row, worded as the game words it — so a test asserts the transcript's words. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): string {
  // A reason sits in its subsystem's folder (row-folders W3): find the shipped row by its word.
  const dir = fileURLToPath(new URL('../../../../../../content/platform/content/reasons/', import.meta.url));
  const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r === `${code}.yaml` || r.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no shipped reason '${code}'`);
  const file = `${dir}${rel}`;
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  // Flattened, as a reader sees it (the row's text is markup-escaped).
  return Mml.flatten(makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`).say(facts).toString());
}

let kept: KeptFake;

/** Who is on the line now. */
function signedIn(...who: Stuff[]): void {
  vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue(who as never);
  vi.spyOn(PlayerApi, 'connectedAvatarAt').mockImplementation(((path: string) =>
    who.find((w) => w.getIdentityPath() === path) ?? null) as never);
}

beforeEach(() => {
  StuffApi.clearAll();
  installStore();
  kept = installKeptFake();
  standUp();
  told.length = 0;
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
    const data = ADS[path];
    return data ? ({ getKind: () => 'ad', getData: () => data, getPath: () => path } as unknown as StoredDocument) : null;
  });
  vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (kind, key, q) =>
    kind === 'ad' && key === 'realm' && q?.eq === 'ooc'
      ? [{ getKind: () => 'ad', getPath: () => GUILD_AD } as unknown as StoredDocument]
      : [],
  );
  // The Prime Minister carries every vacant executive seat's duties — and
  // nothing here asks who anyone IS (the owner, 2026-12-02).
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s) => s === founder);
  vi.spyOn(CompactApi, 'officeExercisers').mockImplementation(async () => [FOUNDER]);
  vi.spyOn(CompactApi, 'isCommitteeMember').mockImplementation(async (s) => s === shopkeeper);
  // The committee arm asks a player body; these people stand in for them.
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Person) as never);
  signedIn();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => ({
    line: wordRow(code, facts),
    topic: 'system',
  })) as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation((to: Stuff) => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (line: unknown) => {
      told.push({ to, line: String(line) });
      return b;
    };
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const rows = (): Doc[] => kept.rows();
const refused = (r: { ok: boolean }): AnyActRefusal => {
  expect(r.ok).toBe(false);
  return r as AnyActRefusal;
};


const worded = (r: { ok: boolean }): string => {
  const x = refused(r);
  return wordRow(x.reason, (x.facts ?? {}) as Record<string, unknown>);
};
const file = (who: Person, ad: string, jobs: string[], answers: string[]) =>
  as(who, () => EmploymentApi.fileApplication({ ad, jobs, answers }));
const IFFY = '/platform/agent/Avatar/iffy';
const BEA = '/platform/agent/Avatar/bea';
const FOUNDER = '/platform/agent/Avatar/founder';

describe('two employers on one filing — each sees and decides only its own (D1, D4)', () => {
  it('⭐ a list spanning two organizations names each row\'s (paths W3c, ruling 4)', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    const both = await as(founder, () => EmploymentApi.applicationsAwaiting());
    expect(both.map((a) => a.at).sort()).toEqual(['test-guild', 'test-tannery']);
  });

  it('⭐ the list, the application and the decline each hold only the reader\'s job', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    const shopList = await as(shopkeeper, () => EmploymentApi.applicationsAwaiting());
    expect(shopList.map((a) => ({ n: a.n, who: a.applicantName, ad: a.adTitle, jobs: a.jobs }))).toEqual([
      { n: 1, who: 'Bea', ad: 'Market Street hands', jobs: [{ noun: 'runner', organizationLabel: 'the testbed chandlery' }] },
    ]);
    const founderList = await as(founder, () => EmploymentApi.applicationsAwaiting());
    expect(founderList.map((a) => a.jobs)).toEqual([[{ noun: 'hand', organizationLabel: 'the testbed tannery' }]]);
    // Each row names the organization whose number it is (paths W3c: the list's word when it spans several).
    expect(founderList.map((a) => [a.organization, a.at])).toEqual([[OTHER, null]]);

    // ⚠ The other employer's job is ABSENT from the read, not merely unlisted.
    const read = await as(shopkeeper, () => EmploymentApi.applicationFor('1'));
    expect(read.ok && read.jobs).toEqual([{ noun: 'runner', organizationLabel: 'the testbed chandlery', state: 'waiting' }]);
    expect(JSON.stringify(read)).not.toContain('tannery');

    const declined = await as(founder, () => EmploymentApi.decline('1', {}));
    expect(declined).toEqual({ ok: true, applicantName: 'Bea', jobs: [{ noun: 'hand', organizationLabel: 'the testbed tannery' }] });
    expect(rows().map((r) => `${String(r.position)}@${String(r.organization)}:${String(r.state)}`)).toEqual([
      `runner@${SHOP}:waiting`,
      `hand@${OTHER}:declined`,
    ]);
    // Decided already: said so, nothing written.
    expect(worded(await as(founder, () => EmploymentApi.decline('1', {})))).toBe('Application 1 is no longer waiting.');
    // The shopkeeper's job still waits on the shopkeeper.
    expect((await as(shopkeeper, () => EmploymentApi.applicationsAwaiting())).map((a) => a.n)).toEqual([1]);
    expect(await as(founder, () => EmploymentApi.applicationsAwaiting())).toEqual([]);
  });

  it("⭐ an application with none of the reader's jobs refuses exactly as one that does not exist", async () => {
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    expect(worded(await as(shopkeeper, () => EmploymentApi.applicationFor('1')))).toBe(
      "You don't appoint for any job on application 1.",
    );
    expect(worded(await as(shopkeeper, () => EmploymentApi.decline('1', {})))).toBe(
      "You don't appoint for any job on application 1.",
    );
    expect(worded(await as(shopkeeper, () => EmploymentApi.applicationFor('99')))).toBe(
      "You don't appoint for any job on application 99.",
    );
    expect(rows()[0]!.state).toBe('waiting');
    expect(await as(bea, () => EmploymentApi.applicationsAwaiting())).toEqual([]);
  });

  it('`at <organization>` reads by organization, and the gate is live there too', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    expect((await as(founder, () => EmploymentApi.applicationsAwaiting(OTHER))).map((a) => a.n)).toEqual([1]);
    expect(await as(founder, () => EmploymentApi.applicationsAwaiting(SHOP))).toEqual([]);
    // ⭐ A re-authored authority: the bare list's key no longer finds it, `at` does.
    other.appointingAuthority = { kind: 'committee', parcel: '/test' } as never;
    expect(await as(founder, () => EmploymentApi.applicationsAwaiting(OTHER))).toEqual([]);
    const both = await as(shopkeeper, () => EmploymentApi.applicationsAwaiting(OTHER));
    expect(both.map((a) => a.jobs.map((j) => j.organizationLabel))).toEqual([['the testbed tannery']]);
  });

  it('⭐ paths D7: each house numbers its own — two of one number, the house named with `at`', async () => {
    other.appointingAuthority = { kind: 'committee', parcel: '/test' } as never;
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    expect(worded(await as(shopkeeper, () => EmploymentApi.applicationFor('1')))).toBe(
      // In path order: the firm's `/corpo/…` before the shop's `/stuff/…`.
      'More than one house you appoint for has an application 1: the testbed tannery and the testbed chandlery. Name one with `at <house>`.',
    );
    // A trailing part of the path, or the house's name.
    const byPath = await as(shopkeeper, () => EmploymentApi.applicationFor('1', 'test-tannery'));
    expect(byPath.ok && byPath.jobs.map((j) => j.organizationLabel)).toEqual(['the testbed tannery']);
    // ⭐ D24: a firm's word is its folder; its row's own trailing part and its whole path answer too.
    for (const word of ['test-tannery/organization', OTHER]) {
      const read = await as(shopkeeper, () => EmploymentApi.applicationFor('1', word));
      expect(read.ok && read.jobs.map((j) => j.organizationLabel)).toEqual(['the testbed tannery']);
    }
    expect(EmploymentApi.findOrganization('test-tannery')?.getIdentityPath()).toBe(OTHER);
    expect(EmploymentApi.findOrganization('test-tannery/organization')?.getIdentityPath()).toBe(OTHER);
    expect(EmploymentApi.findOrganization('test-guild')?.getIdentityPath()).toBe(GUILD);
    const byName = await as(shopkeeper, () => EmploymentApi.applicationFor('1', 'chandlery'));
    expect(byName.ok && byName.jobs.map((j) => j.organizationLabel)).toEqual(['the testbed chandlery']);
    expect(worded(await as(shopkeeper, () => EmploymentApi.applicationFor('1', 'bakery')))).toBe(
      'No house called bakery has an application 1 for you.',
    );
    const d = await as(shopkeeper, () => EmploymentApi.decline('1', { at: 'tannery' }));
    expect(d.ok && d.jobs.map((j) => j.organizationLabel)).toEqual(['the testbed tannery']);
    expect(rows().map((r) => `${String(r.position)}@${String(r.organization)}:${String(r.state)}`)).toEqual([
      `runner@${SHOP}:waiting`,
      `hand@${OTHER}:declined`,
    ]);
  });

  it('`house application` shows the shared answers and the reader\'s own supplements, never another job\'s', async () => {
    await file(bea, SHOP_HANDS, ['hand', 'porter'], ['I know rope', '', 'yes']);
    const read = await as(shopkeeper, () => EmploymentApi.applicationFor('1'));
    expect(read.ok && read.answers.map((a) => `${a.ask} ${a.answer}`)).toEqual([
      'Why do you want the work? I know rope',
      'Anything else we should know? ',
      'Can you lift a full crate on your own? yes',
    ]);
    expect(read.ok && read.applicantName).toBe('Bea');
    expect(read.ok && read.ago).toBe('just now');
  });

  it('`--for` declines one job and leaves the rest; a job not on it is refused by its row', async () => {
    await file(bea, SHOP_HANDS, ['hand', 'porter'], ['x', '', 'yes']);
    expect(refused(await as(shopkeeper, () => EmploymentApi.decline('1', { position: 'cook' }))).reason).toBe(
      'hiring-no-such-job',
    );
    const d = await as(shopkeeper, () => EmploymentApi.decline('1', { position: 'porter' }));
    expect(d.ok && d.jobs.map((j) => j.noun)).toEqual(['porter']);
    expect(rows().map((r) => `${String(r.position)}:${String(r.state)}`)).toEqual(['hand:waiting', 'porter:declined']);
  });
});

describe('the decline, told — the note only when written (D5)', () => {
  it('⭐ signed in: told at once, with the note; the row marks it told', async () => {
    await file(bea, MARKET_HANDS, ['hand'], ['Tuesdays']);
    signedIn(bea);
    await as(founder, () => EmploymentApi.decline('1', { note: 'Come back in spring.' }));
    expect(told.filter((t) => t.to === bea).map((t) => t.line)).toEqual([
      'Your application through Market Street hands was declined for hand at the testbed tannery. The note: "Come back in spring."',
    ]);
    expect(rows()[0]!.toldApplicant).toBe(true);
    expect(rows()[0]!.note).toBe('Come back in spring.');
  });

  it('no note written → none shown, none kept', async () => {
    await file(bea, MARKET_HANDS, ['hand'], ['Tuesdays']);
    signedIn(bea);
    await as(founder, () => EmploymentApi.decline('1', { note: '  ' }));
    expect(told.filter((t) => t.to === bea).map((t) => t.line)).toEqual([
      'Your application through Market Street hands was declined for hand at the testbed tannery.',
    ]);
    expect(rows()[0]!.note).toBeNull();
  });
});

describe('the sign-in notices — once each, then marked (D5)', () => {
  it('⭐ a decline while signed out is told at the next sign-in, once', async () => {
    await file(bea, MARKET_HANDS, ['hand'], ['Tuesdays']);
    await as(founder, () => EmploymentApi.decline('1', { note: 'Not yet.' }));
    expect(rows()[0]!.toldApplicant).toBe(false);
    const first = await as(bea, () => EmploymentApi.owedHiringNotices(BEA));
    expect(first.map((l) => Mml.flatten(l.toString()))).toEqual([
      'Your application through Market Street hands was declined for hand at the testbed tannery. The note: "Not yet."',
    ]);
    expect(await as(bea, () => EmploymentApi.owedHiringNotices(BEA))).toEqual([]);
  });

  it('⭐ the authority signed out is told the count at sign-in, once; withdrawn never counts', async () => {
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    await file(bea, GUILD_AD, [], ['the Post', 'yes', '']);
    await file(dee(), GUILD_AD, [], ['constable', 'yes', '']);
    await as(dee(), () => EmploymentApi.withdraw({}));
    const first = await as(founder, () => EmploymentApi.owedHiringNotices(FOUNDER));
    expect(first.map((l) => Mml.flatten(l.toString()))).toEqual([
      '2 applications are waiting for you. (`house applications`)',
    ]);
    expect(await as(founder, () => EmploymentApi.owedHiringNotices(FOUNDER))).toEqual([]);
    // A new one is one more line, singular.
    await file(cal(), GUILD_AD, [], ['constable', 'yes', '']);
    const next = await as(founder, () => EmploymentApi.owedHiringNotices(FOUNDER));
    expect(next.map((l) => Mml.flatten(l.toString()))).toEqual(['1 application is waiting for you. (`house applications`)']);
  });

  it('an authority told live at filing is not told again at sign-in', async () => {
    signedIn(founder);
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    expect(await as(founder, () => EmploymentApi.owedHiringNotices(FOUNDER))).toEqual([]);
  });

  it("⛔ only the body whose identity it is may read its notices", async () => {
    await file(bea, MARKET_HANDS, ['hand'], ['Tuesdays']);
    await as(founder, () => EmploymentApi.decline('1', {}));
    await expect(as(iffy, async () => EmploymentApi.owedHiringNotices(BEA))).rejects.toThrow(/denied/);
    expect(rows()[0]!.toldApplicant).toBe(false);
  });
});

function dee(): Person {
  return (StuffApi.findByTemplatePath('/platform/agent/Avatar/dee') as Person | undefined) ?? person('Dee', '/platform/agent/Avatar/dee');
}
function cal(): Person {
  return (StuffApi.findByTemplatePath('/platform/agent/Avatar/cal') as Person | undefined) ?? person('Cal', '/platform/agent/Avatar/cal');
}

describe('appoint — asks `requires`, closes the application or records the appointment (D1, D3)', () => {
  it("⭐ a seat that hires members refuses a non-member, in the transcript's words, and hires nobody", async () => {
    const verdict = await as(founder, () => employer.appoint(bea as never, 'constable'));
    expect(worded(verdict)).toBe("Bea can't be constable at the Constabulary: it hires members of the Moderators' Guild.");
    expect(employer.holdersOf('constable')).toEqual([]);
    expect(rows()).toEqual([]);
  });

  it('⭐ admitting an applicant closes their application as appointed, and they are told', async () => {
    await file(iffy, GUILD_AD, [], ['constable, the floor', 'yes', '']);
    signedIn(iffy);
    const verdict = await as(founder, () => guild.appoint(iffy as never, 'member'));
    expect(verdict.ok && { ...verdict, employment: undefined }).toEqual({
      ok: true,
      employment: undefined,
      name: 'Iffy',
      noun: 'member',
      organizationLabel: "the Moderators' Guild",
      membership: true,
      closed: [1],
    });
    expect(rows()[0]).toMatchObject({ state: 'appointed', decidedBy: FOUNDER, toldApplicant: true });
    expect(told.filter((t) => t.to === iffy).map((t) => t.line)).toEqual(["You've been admitted to the Moderators' Guild."]);
    expect(await as(founder, () => EmploymentApi.applicationsAwaiting())).toEqual([]);
    expect((await as(iffy, () => EmploymentApi.applicationsMine()))[0]!.jobs[0]!.state).toBe('appointed');
  });

  it('⭐ a member appointed to a guild-hired seat with no application: a direct appointment row, born appointed', async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    signedIn(iffy);
    told.length = 0;
    const verdict = await as(founder, () => employer.appoint(iffy as never, 'constable'));
    expect(verdict.ok && verdict.closed).toEqual([]);
    const direct = rows().filter((r) => r.organization === EMPLOYER);
    expect(direct).toHaveLength(1);
    expect(direct[0]).toMatchObject({ ad: null, state: 'appointed', applicant: IFFY, position: 'constable', toldApplicant: true });
    expect(told.filter((t) => t.to === iffy).map((t) => t.line)).toEqual([
      "You've been appointed constable at the Constabulary.",
    ]);
    // A direct appointment is no application: not the applicant's, not the authority's.
    expect(await as(iffy, () => EmploymentApi.applicationsMine())).toEqual([]);
    const n = String(direct[0]!.n);
    expect(refused(await as(founder, () => EmploymentApi.applicationFor(n))).reason).toBe('hiring-not-yours');
  });

  it('an appointee signed out is told at the next sign-in, once', async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    expect(rows()[0]!.toldApplicant).toBe(false);
    const owed = await as(iffy, () => EmploymentApi.owedHiringNotices(IFFY));
    expect(owed.map((l) => Mml.flatten(l.toString()))).toEqual(["You've been admitted to the Moderators' Guild."]);
    expect(await as(iffy, () => EmploymentApi.owedHiringNotices(IFFY))).toEqual([]);
  });

  it('appointing yourself tells nobody and owes nothing', async () => {
    await as(founder, () => guild.appoint(founder as never, 'member'));
    expect(rows()[0]).toMatchObject({ applicant: FOUNDER, toldApplicant: true });
    expect(told).toEqual([]);
  });

  it('an on-the-spot seat writes no row — though someone appointed there by another is still told; an NPC never has one', async () => {
    shop.positions = [{ key: 'hand', noun: 'hand', label: 'x', wageRate: 1, headcount: 1, hiring: 'on-the-spot' }] as never;
    signedIn(bea);
    await as(shopkeeper, () => shop.appoint(bea as never, 'hand'));
    expect(told.filter((t) => t.to === bea).map((t) => t.line)).toEqual([
      "You've been appointed hand at the testbed chandlery.",
    ]);
    const npc = person('Rook', '/world/testbed/agent/rook');
    await as(founder, () => employer.appoint(npc as never, 'constable'));
    expect(rows()).toEqual([]);
  });
});

describe('`endedAt` — the one exit funnel stamps it (D7)', () => {
  const appointed = (): Doc => rows().find((r) => r.organization === EMPLOYER)!;
  beforeEach(async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    await as(founder, () => employer.appoint(iffy as never, 'constable'));
    expect(appointed().endedAt).toBeNull();
  });

  it('on a quit', async () => {
    await as(iffy, () => iffy.quitJob(EMPLOYER));
    expect(appointed().endedAt).not.toBeNull();
    // The guild row is untouched — a different organization.
    expect(rows().find((r) => r.organization === GUILD)!.endedAt).toBeNull();
  });

  it('on a dismissal', async () => {
    await as(founder, () => employer.dismiss(iffy as never));
    expect(appointed().endedAt).not.toBeNull();
  });

  it('on vacating — the staff seat only: a membership seat does not vacate (D14)', async () => {
    await EmploymentApi.vacate(iffy as never);
    expect(appointed().endedAt).not.toBeNull();
    expect(rows().find((r) => r.organization === GUILD)!.endedAt).toBeNull();
  });
});

/* ─────────────────── the guild (W4 — D7, D14, D3) ─────────────────── */

describe('`rosterOf` — who may read a guild\'s roster (D7)', () => {
  beforeEach(async () => {
    // The employer's authority is the shopkeeper's committee here, so the
    // guild's authority (the guild master — the founder) and the employer's are two people.
    employer.appointingAuthority = { kind: 'committee', parcel: '/test' } as never;
    await file(iffy, GUILD_AD, [], ['constable, the floor', 'yes', '']);
    await as(founder, () => guild.appoint(iffy as never, 'member'));
  });
  const read = (who: Person) => as(who, () => EmploymentApi.rosterOf(GUILD));

  it("the guild's appointing authority reads it — named by its path or by its key", async () => {
    expect((await read(founder)).ok).toBe(true);
    const byKey = await as(founder, () => EmploymentApi.rosterOf('test-guild'));
    expect(byKey.ok && byKey.organizationLabel).toBe("the Moderators' Guild");
  });

  it('a name or path that names no organization refuses — never silent', async () => {
    const r = await as(founder, () => EmploymentApi.rosterOf('/stuff/idea/Organization/nobody'));
    expect(refused(r).reason).toBe('no-such-name');
  });

  it('a member reads it', async () => {
    expect((await read(iffy)).ok).toBe(true);
  });

  it("⭐ the authority of an employer that hires from the guild — both rows agreeing — reads it", async () => {
    expect((await read(shopkeeper)).ok).toBe(true);
  });

  it('⭐ an employer the guild names but whose seat does not require the guild back is refused (D8)', async () => {
    employer.positions = [{ key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, headcount: 5 }] as never;
    const r = refused(await read(shopkeeper));
    expect(r.reason).toBe('hiring-roster-closed');
  });

  it("⭐ anybody else — not a member, not an employer — is refused, in the row's words", async () => {
    const r = await read(bea);
    expect(refused(r).reason).toBe('hiring-roster-closed');
    expect(worded(r)).toBe("You can't read the roster of the Moderators' Guild.");
  });
});

describe('`rosterOf` — the members, from the durable record (D7, G10)', () => {
  it("each member, since when, and what they said they want; a direct appointment wants nothing", async () => {
    await file(iffy, GUILD_AD, [], ['constable, the floor', 'yes', '']);
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    await as(founder, () => guild.appoint(bea as never, 'member'));
    const r = await as(founder, () => EmploymentApi.rosterOf(GUILD));
    expect(r.ok && r.members).toEqual({
      noun: 'member',
      people: [
        { name: 'Iffy', since: 'today', wants: 'constable, the floor' },
        { name: 'Bea', since: 'today', wants: null },
      ],
    });
    // The guild's one seat is its membership: no chart beside it.
    expect(r.ok && r.chart).toEqual([]);
  });

  it('⭐ G10: two choose-any-of questions — every answer, joined, once each', async () => {
    const ad = ADS[GUILD_AD]!;
    const before = ad.questions;
    ad.questions = [
      ...(before as unknown[]),
      { ask: 'Which hours suit you?', kind: 'any-of', choices: ['mornings', 'evenings', 'constable'] },
    ];
    try {
      await file(iffy, GUILD_AD, [], ['constable, the Post', 'yes', '', 'evenings, constable']);
    } finally {
      ad.questions = before;
    }
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    const r = await as(founder, () => EmploymentApi.rosterOf(GUILD));
    expect(r.ok && r.members!.people[0]!.wants).toBe('constable, the Post, evenings');
  });

  it('⭐ a member who is signed out is still on it — the record, not a live body', async () => {
    kept.putHire(GUILD, {
      n: 9,
      ad: GUILD_AD,
      applicant: '/platform/agent/Avatar/gone',
      applicantName: 'Gone',
      filedAt: 0,
      answers: [{ ask: 'What would you like to do?', answer: 'the floor', kind: 'any-of' }],
      seats: [{ position: 'member', state: 'appointed', decidedAt: 0, endedAt: null, supplement: [] }],
    });
    expect(guild.holdersOf('member')).toEqual([]);
    const r = await as(founder, () => EmploymentApi.rosterOf(GUILD));
    expect(r.ok && r.members!.people).toEqual([{ name: 'Gone', since: expect.any(String), wants: 'the floor' }]);
  });

  it('⭐ #319: as of an instant, who held it then — not who came since, and still whoever has left', async () => {
    const seat = (n: number, who: string, decidedAt: number, endedAt: number | null): void => {
      kept.putHire(GUILD, {
        n, ad: GUILD_AD, applicant: `/platform/agent/Avatar/${who}`, applicantName: who, filedAt: 0, answers: [],
        seats: [{ position: 'member', state: 'appointed', decidedAt, endedAt, supplement: [] }],
      });
    };
    seat(21, 'stayed', 100, null);
    seat(22, 'left', 100, 600);
    seat(23, 'came', 600, null);
    seat(24, 'long-gone', 100, 300);
    const votes = makeStuff(() => new VoteLogic());
    // The close is a real instant; a seat is dated in game time.
    const roll = async (atMs?: number): Promise<string[]> =>
      (await ExecutionContextApi.runRoot(votes, 'test', () => EmploymentApi.rollOf(GUILD, 'member', atMs), { acting: { system: 'test' } }))
        .map((p) => p.split('/').pop()!).sort();
    expect(await roll()).toEqual(['came', 'stayed']);
    expect(await roll(WorldClockApi.realAt(500))).toEqual(['left', 'stayed']);
  });

  it('a membership that ended is off it', async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    await as(iffy, () => iffy.quitJob(GUILD));
    const r = await as(founder, () => EmploymentApi.rosterOf(GUILD));
    expect(r.ok && r.members!.people).toEqual([]);
  });

  it("⭐ `house roster at` prints the transcript's lines", async () => {
    await file(iffy, GUILD_AD, [], ['constable, the floor', 'yes', '']);
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    told.length = 0;
    const context = CommandApi.createCommandContext({
      commandGiver: founder as never,
      location: market as never,
      commandText: `house roster at ${GUILD}`,
      executionId: 'test',
      commandId: 'test',
      verb: 'house',
    } as never);
    const controller = makeStuff(() => new HouseRosterController());
    await as(founder, () => controller.execute({ organization: GUILD } as never, context));
    const said = told.filter((t) => t.to === founder).map((t) => Mml.flatten(t.line));
    expect(said).toEqual(["The Moderators' Guild — 1 member\n  Iffy   since today   wants: constable, the floor"]);
  });
});

describe('`rosterOf` — the chart names holders by identity (hiring audit)', () => {
  const CLERK = '/stuff/agent/test-clerk';
  beforeEach(() => {
    employer.positions = [
      ...(employer.positions as unknown[]),
      { key: 'clerk', label: 'keeping the books', noun: 'clerk', wageRate: 0, headcount: 2 },
    ] as never;
  });

  it('⭐ two bodies of one row (a generic clone) on the roster: named, never a throw', async () => {
    // A template lookup expects a singleton and threw on two bodies.
    for (let i = 0; i < 2; i++) person('the clerk', CLERK);
    (employer as unknown as { rosterSlots: unknown[] }).rosterSlots = [
      { positionKey: 'clerk', assignee: CLERK, schedule: [] },
    ];
    const r = await as(founder, () => EmploymentApi.rosterOf(EMPLOYER));
    expect(r.ok && r.chart.find((c) => c.key === 'clerk')?.holders.map((h) => h.who)).toEqual(['the clerk']);
  });

  it('⭐ an absent holder is *someone* — never a raw identity path', async () => {
    (employer as unknown as { rosterSlots: unknown[] }).rosterSlots = [
      { positionKey: 'clerk', assignee: '/platform/agent/Avatar/gone', schedule: [] },
    ];
    const r = await as(founder, () => EmploymentApi.rosterOf(EMPLOYER));
    expect(r.ok && r.chart.find((c) => c.key === 'clerk')?.holders).toEqual([{ who: 'someone', shift: 'away' }]);
  });
});

describe('absence — a membership seat does not vacate (D14, G4)', () => {
  it("⭐ the same person's staff seat vacates; their guild membership survives", async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    await as(founder, () => employer.appoint(iffy as never, 'constable'));
    const vacated = await EmploymentApi.vacate(iffy as never);
    expect(vacated).toEqual([EMPLOYER]);
    expect(guild.holdersOf('member')).toEqual([IFFY]);
    expect(employer.holdersOf('constable')).toEqual([]);
    expect(iffy.getEmployment(GUILD)?.status).not.toBe('vacated');
  });

  it('an organization that fails to load is treated as staff: it vacates, as before', async () => {
    await as(founder, () => guild.appoint(iffy as never, 'member'));
    vi.spyOn(StuffApi, 'singleton').mockRejectedValue(new Error('gone'));
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    const vacated = await EmploymentApi.vacate(iffy as never);
    expect(vacated).toEqual([GUILD]);
  });
});
