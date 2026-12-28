/**
 * ⭐⭐ **An ad, an application** (hiring W2 — D1, D8, D9).
 *
 * The board where a reader stands (numbered, title then poster; an ad read
 * from anywhere only when its poster agrees), `apply()`'s two new verdicts
 * (a reviewed seat points to its ad, a guild-hired seat to the guild), the
 * gate at tick, one application per ad, the rows a filing writes (one per
 * ticked job, one number, the answer TEXT kept beside its question), that a
 * reader gets only its own rows, answer checking, withdrawal, and the
 * authority told at once.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import Place from '../../stuff/Place';
import { EmployedMixin } from '../Employed';
import { NamedMixin } from '../../description/Named';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { Question } from '../Question';
import { installKeptFake, type KeptFake } from '../../document/__tests__/kept-fake';
import OrganizationRow from '../../../platform/idea/Organization';
import BusinessEntity from '../../../platform/idea/Business';
import { StuffApi } from '../../../api/stuff';
import { EmploymentApi, type AdConsidered, type ApplicationFiled, type Withdrawn } from '../../../api/employment';
import { DocumentApi } from '../../../api/document';
import { CompactApi } from '../../../api/compact';
import { PlayerApi } from '../../../api/player';
import { MessageApi } from '../../../api/message';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { Document } from '../../persistence/Document';
import type { StoredDocument } from '../../document/StoredDocument';
import type { Stuff } from '../../stuff/Stuff';
import type { AnyActRefusal } from '../../craft/ActPlan';
import { Refusal } from '../../errors';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { CommandApi } from '../../../api/command';
import { Mml } from '../../../api/mml';
import ReasonCatalogue from '../../../platform/idea/catalogue/ReasonCatalogue';
import JobApplyController from '../../../platform/idea/cmd/work/JobApplyController';
import type { CommandContext } from '../../../api/command';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

class Person extends EmployedMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'HiringApplyPerson';
}
class Room extends ContainerMixin(Place) {
  static _mixinName = 'HiringApplyRoom';
}

const MARKET = '/test/place/market';
const SHOP = '/stuff/idea/Business/test-chandlery';
const OTHER = '/stuff/idea/Business/test-tannery';
const GUILD = '/stuff/idea/Organization/test-guild';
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
  return Object.entries(query).every(([k, v]) => doc[k] === v);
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
  vi.spyOn(CompactApi, 'officeExercisers').mockImplementation(async () => ['/platform/agent/Avatar/founder']);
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

/* ───────────────────────── the board ───────────────────────── */

describe('boardAt — what can be applied to from here, numbered (D8, D9)', () => {
  it('⭐ the ads here and the ads from anywhere, numbered by title then poster', async () => {
    const board = await as(iffy, () => EmploymentApi.boardAt(market as never));
    expect(board.ads.map((a) => `${String(a.n)} ${a.ad.title} ${a.ad.postedBy}`)).toEqual([
      `1 Market Street hands ${SHOP}`,
      // Two with one title: told apart by the poster's path.
      `2 Moderators' Guild ${SHOP}`,
      `3 Moderators' Guild ${GUILD}`,
      `4 Shop hands ${SHOP}`,
    ]);
    const guildAd = board.ads[2]!;
    expect(guildAd.posterLabel).toBe("the Moderators' Guild");
    expect(guildAd.jobs.map((j) => `${j.position.key}:${j.reviewer}`)).toEqual(['member:the Guild Master']);
    expect(board.ads[3]!.jobs.map((j) => `${j.position.key}:${j.reviewer}`)).toEqual(['hand:the owner', 'porter:the owner']);
  });

  it('from somewhere with no house, only the ads read from anywhere', async () => {
    const board = await as(iffy, () => EmploymentApi.boardAt(null));
    expect(board.ads.map((a) => a.path)).toEqual([GUILD_AD]);
  });

  it('⚠ an ad claiming `realm: ooc` over a poster that is in the fiction is not read from anywhere', async () => {
    guild.realm = 'world';
    const board = await as(iffy, () => EmploymentApi.boardAt(null));
    expect(board.ads).toEqual([]);
  });

  it('⭐ the seats that hire from an out-of-fiction guild are openings from anywhere — only where both rows agree', async () => {
    const board = await as(iffy, () => EmploymentApi.boardAt(null));
    expect(board.openings.map((o) => `${o.position.key} — ${o.houseLabel}: ${o.howFilled()}`)).toEqual([
      "constable — the Constabulary: hires members of the Moderators' Guild",
    ]);
    // The employer's seat no longer requires the guild back → dropped.
    employer.positions = [{ key: 'constable', label: 'x', noun: 'constable', wageRate: 0, headcount: 5 }] as never;
    expect((await as(iffy, () => EmploymentApi.boardAt(null))).openings).toEqual([]);
  });

  it('⭐ the help-wanted card names a reviewed seat\'s ad, and an on-the-spot card is unchanged', async () => {
    const notices = await EmploymentApi.noticesAt(market as never);
    const hand = notices.find((o) => o.organizationPath === SHOP && o.position.key === 'hand')!;
    expect(hand.describe()).toMatch(/^HELP WANTED — hand, .* a game-hour; no prerequisite; apply through "Shop hands"\.$/);
    const porter = notices.find((o) => o.position.key === 'porter')!;
    expect(porter.describe()).toMatch(/apply through "Shop hands" or "Moderators' Guild"\.$/);
    shop.positions = [seat({ key: 'hand', noun: 'hand', hiring: 'on-the-spot' })] as never;
    const plain = await EmploymentApi.noticesAt(market as never);
    expect(plain[0]!.describe()).toMatch(/^HELP WANTED — hand, .* a game-hour; no prerequisite\.$/);
  });

  it('an ad whose every job is filled is not listed (G14); a membership seat never fills', async () => {
    for (const key of ['hand', 'porter']) {
      const holder = person(key, `/platform/agent/Avatar/${key}-holder`);
      holder.employments = [{ organizationPath: SHOP, positionKey: key, status: 'employed', hiredAt: 0, onShiftSince: null }];
    }
    const board = await as(iffy, () => EmploymentApi.boardAt(market as never));
    expect(board.ads.map((a) => a.ad.title)).toEqual(['Market Street hands', "Moderators' Guild"]);
  });

  it('adNamed: a number, a title, and a title two ads share (each titled with its number and poster)', async () => {
    const one = await as(iffy, () => EmploymentApi.adNamed(market as never, '4'));
    expect(one.kind === 'one' && one.one.ad.title).toBe('Shop hands');
    const byTitle = await as(iffy, () => EmploymentApi.adNamed(market as never, 'shop hands'));
    expect(byTitle.kind === 'one' && byTitle.one.path).toBe(SHOP_HANDS);
    const tie = await as(iffy, () => EmploymentApi.adNamed(market as never, "moderators' guild"));
    expect(tie.kind).toBe('tie');
    expect(tie.kind === 'tie' && tie.titles).toEqual([
      "2  Moderators' Guild — by the testbed chandlery",
      "3  Moderators' Guild — by the Moderators' Guild",
    ]);
    expect((await as(iffy, () => EmploymentApi.adNamed(market as never, '9'))).kind).toBe('none');
  });

  it('⭐ adNamed by document path (G15): on the board, its listing; off it, only when reading', async () => {
    const here = await as(iffy, () => EmploymentApi.adNamed(market as never, SHOP_HANDS));
    expect(here.kind === 'one' && here.one.n).toBe(4);
    // Read from anywhere — the front page's link — but never applied through from there.
    const read = await as(iffy, () => EmploymentApi.adNamed(null, SHOP_HANDS, { reading: true }));
    expect(read.kind === 'one' && read.one.ad.title).toBe('Shop hands');
    expect((await as(iffy, () => EmploymentApi.adNamed(null, SHOP_HANDS))).kind).toBe('none');
    // A well-formed path naming nothing is `none` (`hiring-no-such-ad`), never silent.
    expect((await as(iffy, () => EmploymentApi.adNamed(null, '/test/ads/nothing', { reading: true }))).kind).toBe('none');
  });
});

/* ───────────────────────── apply()'s new verdicts ───────────────────────── */

describe("apply() — a seat that is not filled on the spot takes nobody here (D6)", () => {
  it('⭐ a reviewed seat points to its ad', async () => {
    const verdict = await as(bea, () => shop.apply(bea as never, 'hand'));
    expect(verdict).toEqual({
      ok: false,
      kind: 'reviewed',
      reason: 'hiring-through-ad',
      facts: { position: 'hand', organization: 'the testbed chandlery', ads: '"Shop hands"' },
    });
    expect(bea.getEmployment(SHOP)).toBeUndefined();
  });

  it("⭐ a guild-hired seat points to the guild and its ad (the transcript's line)", async () => {
    const verdict = await as(bea, () => employer.apply(bea as never, 'constable'));
    expect(verdict).toEqual({
      ok: false,
      kind: 'members',
      reason: 'hiring-through-guild',
      facts: {
        position: 'constable',
        organization: 'the Constabulary',
        guild: "the Moderators' Guild",
        ad: "Moderators' Guild",
      },
    });
  });

  it('an on-the-spot seat still hires on the spot', async () => {
    shop.positions = [seat({ key: 'hand', noun: 'hand', hiring: 'on-the-spot' })] as never;
    expect(await as(bea, () => shop.apply(bea as never, 'hand'))).toEqual({ ok: true });
    expect(bea.getEmployment(SHOP)?.positionKey).toBe('hand');
  });
});

/* ───────────────────────── the gate at tick ───────────────────────── */

describe('considerAd — asked before any question', () => {
  it('several jobs and none ticked → every job, to choose among', async () => {
    const c = (await as(bea, () => EmploymentApi.considerAd(SHOP_HANDS, []))) as AdConsidered;
    expect(c.ok).toBe(true);
    expect(c.choose).toBe(true);
    expect(c.choices).toEqual(['hand', 'porter']);
    expect(c.questions).toEqual([]);
  });

  it('⭐ ticked jobs → the shared questions then their supplements, each once', async () => {
    const c = (await as(bea, () => EmploymentApi.considerAd(SHOP_HANDS, ['hand', 'porter']))) as AdConsidered;
    expect(c.choose).toBe(false);
    expect(c.questions.map((q) => q.ask)).toEqual([
      'Why do you want the work?',
      'Anything else we should know?',
      'Can you lift a full crate on your own?',
    ]);
  });

  it('two jobs sharing a noun are offered as *noun at employer*', async () => {
    shop.positions = [seat({ key: 'runner', noun: 'hand', ads: [MARKET_HANDS] })] as never;
    const c = (await as(bea, () => EmploymentApi.considerAd(MARKET_HANDS, []))) as AdConsidered;
    expect(c.choices).toEqual(['hand at the testbed chandlery', 'hand at the testbed tannery']);
  });

  it('a job the ad does not have is refused, listing its jobs', async () => {
    const r = refused(await as(bea, () => EmploymentApi.considerAd(SHOP_HANDS, ['cook'])));
    expect(r).toEqual({
      ok: false,
      reason: 'hiring-no-such-job',
      facts: { what: 'cook', ad: 'Shop hands', jobs: 'hand and porter' },
    });
  });

  it('a filled job has no opening; a held one is held', async () => {
    bea.employments = [{ organizationPath: SHOP, positionKey: 'hand', status: 'employed', hiredAt: 0, onShiftSince: null }];
    expect(refused(await as(bea, () => EmploymentApi.considerAd(SHOP_HANDS, ['hand']))).reason).toBe('hiring-already-held');
    expect(refused(await as(iffy, () => EmploymentApi.considerAd(SHOP_HANDS, ['hand']))).reason).toBe('hiring-no-opening');
  });

  it('⭐ a seat on an ad that requires membership refuses a non-member in the transcript\'s words', async () => {
    shop.positions = [seat({ key: 'hand', noun: 'hand', ads: [SHOP_HANDS], requires: { member: GUILD } })] as never;
    expect(refused(await as(bea, () => EmploymentApi.considerAd(SHOP_HANDS, ['hand'])))).toEqual({
      ok: false,
      reason: 'hiring-not-member',
      facts: { who: 'You', position: 'hand', organization: 'the testbed chandlery', guild: "the Moderators' Guild" },
    });
  });
});

/* ───────────────────────── filing ───────────────────────── */

const file = (who: Person, ad: string, jobs: string[], answers: string[]) =>
  as(who, () => EmploymentApi.fileApplication({ ad, jobs, answers }));

describe('fileApplication — one row per ticked job, one number (D1)', () => {
  it('⭐ writes a row per job with the answer TEXT beside its question; supplements on their own job only', async () => {
    const filed = (await file(bea, SHOP_HANDS, ['hand', 'porter'], ['I like rope', '', 'y'])) as ApplicationFiled;
    // ⭐ One application to the house, numbered by the house (paths D7).
    expect(filed).toEqual({
      ok: true,
      filed: [{ n: 1, organizationLabel: 'the testbed chandlery', reviewer: 'the owner' }],
    });
    const [hand, porter] = rows();
    expect(hand).toMatchObject({
      n: 1,
      ad: SHOP_HANDS,
      adTitle: 'Shop hands',
      applicant: '/platform/agent/Avatar/bea',
      applicantName: 'Bea',
      organization: SHOP,
      position: 'hand',
      authorityKey: 'committee:/test',
      state: 'waiting',
      answers: [
        { ask: 'Why do you want the work?', answer: 'I like rope' },
        // ⭐ An optional question skipped with enter is kept as an empty answer.
        { ask: 'Anything else we should know?', answer: '' },
      ],
      supplement: [],
    });
    expect(porter).toMatchObject({
      n: 1,
      position: 'porter',
      supplement: [{ ask: 'Can you lift a full crate on your own?', answer: 'yes' }],
    });
  });

  it("⭐ a guild's any-of answer is kept as the choices named; the filing joins the guild", async () => {
    const filed = (await file(iffy, GUILD_AD, [], ['Constable, the floor', 'yes', ''])) as ApplicationFiled;
    expect(filed.filed).toEqual([{ n: 1, organizationLabel: "the Moderators' Guild", reviewer: 'the Guild Master' }]);
    expect(rows()[0]).toMatchObject({
      authorityKey: 'office:guild-master',
      answers: [
        { ask: 'What would you like to do?', answer: 'constable, the floor', kind: 'any-of' },
        { ask: 'Are you 18 or over?', answer: 'yes' },
        { ask: 'Off-platform handles (Twitch, Discord, YouTube)', answer: '' },
      ],
    });
  });

  it('⭐ each house numbers its own: a filing for jobs at two houses is two applications (paths D7)', async () => {
    await file(bea, SHOP_HANDS, ['hand'], ['x', '']);
    const second = (await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays'])) as ApplicationFiled;
    expect(second.filed.map((a) => `${String(a.n)} ${a.organizationLabel}`)).toEqual([
      '2 the testbed chandlery',
      '1 the testbed tannery',
    ]);
    expect(rows().map((r) => `${String(r.n)}:${String(r.organization)}#${String(r.position)}`)).toEqual([
      `1:${SHOP}#hand`,
      `2:${SHOP}#runner`,
      `1:${OTHER}#hand`,
    ]);
    // Kept at <org>/hires/<n>, private to the applicant (the authority reads by its seat).
    expect([...kept.docs.keys()]).toEqual([`${SHOP}/hires/1`, `${SHOP}/hires/2`, `${OTHER}/hires/1`]);
    expect(kept.readers.get(`${OTHER}/hires/1`)).toEqual({ mode: 'private', allow: '/platform/agent/Avatar/bea' });
  });

  it('⭐ #195: the same application twice at one moment — only one is filed', async () => {
    const [a, b] = await Promise.all([
      file(iffy, GUILD_AD, [], ['constable', 'yes', '']),
      file(iffy, GUILD_AD, [], ['constable', 'yes', '']),
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(refused(a.ok ? b : a).reason).toBe('hiring-already-applied');
    expect(rows()).toHaveLength(1);
  });

  it('⭐ a withdrawal writes only at the organizations whose turns it holds (sweep-2 review, turns)', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    // The application at the other house was filed after the turns were taken.
    const all = DocumentApi.findKept.bind(DocumentApi);
    vi.spyOn(DocumentApi, 'findKept').mockImplementationOnce(async (...args: Parameters<typeof all>) =>
      (await all(...args)).filter((d) => !d.getPath().startsWith(`${OTHER}/`)),
    );
    await as(bea, () => EmploymentApi.withdraw({}));
    const states = Object.fromEntries(rows().map((r) => [`${String(r.organization)}#${String(r.position)}`, r.state]));
    expect(states).toMatchObject({ [`${OTHER}#hand`]: 'waiting', [`${SHOP}#runner`]: 'withdrawn' });
  });

  it('⭐ an answer that is not one keeps nothing: refused by its row, no row written', async () => {
    const r = refused(await file(iffy, GUILD_AD, [], ['constable', 'perhaps', '']));
    expect(r.reason).toBe('hiring-answer-not-yes-no');
    const choice = refused(await file(iffy, GUILD_AD, [], ['juggling', 'yes', '']));
    expect(choice).toEqual({
      ok: false,
      reason: 'hiring-answer-not-a-choice',
      facts: { question: 'What would you like to do?', words: 'juggling', choices: 'constable, the floor, the Post' },
    });
    expect(refused(await file(iffy, GUILD_AD, [], ['', 'yes', ''])).reason).toBe('hiring-answer-empty');
    expect(rows()).toEqual([]);
  });

  it('⭐ one application per ad at a time — and again once it is withdrawn', async () => {
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    expect(refused(await as(iffy, () => EmploymentApi.considerAd(GUILD_AD, [])))).toEqual({
      ok: false,
      reason: 'hiring-already-applied',
      facts: { ad: "Moderators' Guild" },
    });
    // Somebody else, and the same person through another ad, are not held up.
    expect((await as(bea, () => EmploymentApi.considerAd(GUILD_AD, []))).ok).toBe(true);
    expect((await as(iffy, () => EmploymentApi.considerAd(SHOP_HANDS, ['hand']))).ok).toBe(true);
    await as(iffy, () => EmploymentApi.withdraw({ application: '1' }));
    expect((await as(iffy, () => EmploymentApi.considerAd(GUILD_AD, []))).ok).toBe(true);
  });

  it('⭐ the authority signed in is told at once, and the row remembers it (D5)', async () => {
    signedIn(founder, bea);
    await file(iffy, GUILD_AD, [], ['constable, the floor', 'yes', '']);
    const toFounder = told.filter((t) => t.to === founder).map((t) => t.line);
    expect(toFounder).toEqual(["Iffy applied through Moderators' Guild: member. (`house application 1 at test-guild`)"]);
    expect(told.filter((t) => t.to === bea)).toEqual([]);
    expect(rows()[0]!.toldAuthority).toEqual(['/platform/agent/Avatar/founder']);
  });
});

/* ───────────────────────── the applicant's side ───────────────────────── */

describe("applicationsMine and withdraw — the applicant's own rows only", () => {
  it('⭐ a reader gets only its own rows', async () => {
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    const mine = await as(bea, () => EmploymentApi.applicationsMine());
    expect(mine).toEqual([
      {
        n: 1,
        adTitle: 'Market Street hands',
        jobs: [{ noun: 'runner', organizationLabel: 'the testbed chandlery', state: 'waiting' }],
      },
      {
        n: 1,
        adTitle: 'Market Street hands',
        jobs: [{ noun: 'hand', organizationLabel: 'the testbed tannery', state: 'waiting' }],
      },
    ]);
    expect((await as(iffy, () => EmploymentApi.applicationsMine())).map((a) => a.n)).toEqual([1]);
  });

  it("a declined job shows the employer's note", async () => {
    await file(bea, SHOP_HANDS, ['hand'], ['x', '']);
    const seat = (kept.docs.get(`${SHOP}/hires/1`)!.data.seats as Doc[])[0]!;
    seat.state = 'declined';
    seat.note = 'Come back in spring.';
    const mine = await as(bea, () => EmploymentApi.applicationsMine());
    expect(mine[0]!.jobs[0]!.state).toBe('declined — "Come back in spring."');
  });

  it('withdraw one job of an application, by its number and --for', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    const w = (await as(bea, () => EmploymentApi.withdraw({ application: '1', position: 'runner' }))) as Withdrawn;
    expect(w.withdrawn).toEqual([
      { n: 1, adTitle: 'Market Street hands', jobs: [{ noun: 'runner', organizationLabel: 'the testbed chandlery' }] },
    ]);
    expect(rows().map((r) => `${String(r.position)}:${String(r.state)}`)).toEqual(['runner:withdrawn', 'hand:waiting']);
  });

  it('withdraw by the ad\'s title, and bare withdraws everything still waiting', async () => {
    await file(bea, SHOP_HANDS, ['hand'], ['x', '']);
    await file(bea, MARKET_HANDS, ['runner'], ['Tuesdays']);
    const byTitle = (await as(bea, () => EmploymentApi.withdraw({ application: 'shop hands' }))) as Withdrawn;
    expect(byTitle.withdrawn.map((w) => w.n)).toEqual([1]);
    const bare = (await as(bea, () => EmploymentApi.withdraw({}))) as Withdrawn;
    expect(bare.withdrawn.map((w) => w.n)).toEqual([2]);
    expect(refused(await as(bea, () => EmploymentApi.withdraw({})))).toEqual({
      ok: false,
      reason: 'hiring-nothing-waiting',
      facts: {},
    });
  });

  it('⭐ two applications through ads of one title: refused, numbered — neither withdrawn', async () => {
    await file(iffy, SHOP_GUILD_AD, ['porter'], ['yes']);
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    const r = refused(await as(iffy, () => EmploymentApi.withdraw({ application: "moderators' guild" })));
    expect(r).toEqual({
      ok: false,
      reason: 'hiring-ad-ambiguous',
      facts: {
        what: "moderators' guild",
        ads: "1  Moderators' Guild — porter at the testbed chandlery; 1  Moderators' Guild — member at the Moderators' Guild",
      },
    });
    expect(rows().map((x) => x.state)).toEqual(['waiting', 'waiting']);
  });

  it('⭐ two of your applications share a number (each house numbers its own): refused, each named — neither withdrawn', async () => {
    await file(bea, MARKET_HANDS, ['runner', 'hand'], ['Tuesdays']);
    expect(refused(await as(bea, () => EmploymentApi.withdraw({ application: '1' })))).toEqual({
      ok: false,
      reason: 'hiring-application-yours-ambiguous',
      facts: {
        n: '1',
        applications:
          '1 at the testbed chandlery (through Market Street hands); 1 at the testbed tannery (through Market Street hands)',
      },
    });
    expect(rows().map((x) => x.state)).toEqual(['waiting', 'waiting']);
  });

  it("⚠ nobody withdraws somebody else's application", async () => {
    await file(iffy, GUILD_AD, [], ['constable', 'yes', '']);
    expect(refused(await as(bea, () => EmploymentApi.withdraw({ application: '1' })))).toEqual({
      ok: false,
      reason: 'hiring-nothing-waiting',
      facts: { what: '1' },
    });
    expect(rows()[0]!.state).toBe('waiting');
  });
});


/* ───────────────────────── `job apply`, asked ───────────────────────── */

const CANCEL = Symbol('cancel');

/**
 * Drive `job apply` as the dispatcher would, with a prompt strip that types
 * `answers` in order — a rejected answer keeps its question open (the next
 * answer is typed into it), `CANCEL` cancels.
 */
async function apply(
  who: Person,
  model: Record<string, unknown>,
  answers: (string | typeof CANCEL)[],
): Promise<{ asked: string[]; invalid: string[]; refusals: AnyActRefusal[]; lines: string[] }> {
  const asked: string[] = [];
  const invalid: string[] = [];
  const refusals: AnyActRefusal[] = [];
  const queue = [...answers];
  const interactive = {
    promptText: async (label: string, opts?: { validate?: (r: string) => Promise<true | string> | true | string }) => {
      asked.push(label);
      for (;;) {
        const next = queue.shift();
        if (next === undefined || next === CANCEL) throw new Error('cancelled');
        const ok = opts?.validate ? await opts.validate(next) : true;
        if (ok === true) return next;
        invalid.push(ok);
      }
    },
  };
  const context = {
    commandGiver: who,
    location: market,
    note: vi.fn(),
    refuse: (r: AnyActRefusal) => refusals.push(r),
    requireInteractive: () => interactive,
  } as unknown as CommandContext;
  const start = told.length;
  await as(who, () => makeStuff(() => new JobApplyController()).execute({ subcommand: 'apply', ...model } as never, context));
  return { asked, invalid, refusals, lines: told.slice(start).filter((t) => t.to === who).map((t) => t.line) };
}

describe('`job apply` — the questions, asked, and the application filed', () => {
  it("⭐ the guild: the transcript's questions and lines, and the stored answers", async () => {
    const r = await apply(iffy, { ad: '3' }, ['constable, the floor', 'yes', '']);
    expect(r.refusals).toEqual([]);
    expect(r.asked).toEqual([
      'What would you like to do? (any of: constable, the floor, the Post)',
      'Are you 18 or over? (yes/no)',
      'Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.',
    ]);
    expect(r.lines).toEqual([
      "Applying for: member (the Moderators' Guild).",
      // The transcript's line (paths D7): the number is the guild's own.
      "Your application 1 to the Moderators' Guild is filed. The Guild Master will read it.",
    ]);
    expect(rows()[0]!.answers).toEqual([
      { ask: 'What would you like to do?', answer: 'constable, the floor', kind: 'any-of' },
      { ask: 'Are you 18 or over?', answer: 'yes' },
      { ask: 'Off-platform handles (Twitch, Discord, YouTube)', answer: '' },
    ]);
  });

  it('⭐ several jobs: which jobs first, then each question once; a wrong answer keeps the question open', async () => {
    const r = await apply(bea, { ad: 'shop hands' }, ['', 'hand, porter', 'I like rope', '', 'maybe', 'yes']);
    expect(r.refusals).toEqual([]);
    expect(r.asked).toEqual([
      'Which jobs? (any of: hand, porter)',
      'Why do you want the work?',
      'Anything else we should know? — optional. Press enter to skip.',
      'Can you lift a full crate on your own? (yes/no)',
    ]);
    expect(r.invalid).toEqual(['Name at least one of the jobs.', 'Answer yes or no.']);
    expect(r.lines).toEqual([
      'Applying for: hand and porter (the testbed chandlery).',
      'Your application 1 to the testbed chandlery is filed. The owner will read it.',
    ]);
    expect(rows().map((x) => `${String(x.position)}:${JSON.stringify(x.supplement)}`)).toEqual([
      'hand:[]',
      'porter:[{"ask":"Can you lift a full crate on your own?","answer":"yes"}]',
    ]);
  });

  it('--for ticks a job and skips the which-jobs question; jobs at two employers', async () => {
    const r = await apply(bea, { ad: '1', jobs: ['runner', 'hand'] }, ['Tuesdays']);
    expect(r.asked).toEqual(['Which days can you work?']);
    expect(r.lines).toEqual([
      'Applying for: runner (the testbed chandlery); hand (the testbed tannery).',
      'Your application 1 to the testbed chandlery is filed. The owner will read it.\nYour application 1 to the testbed tannery is filed. The owner will read it.',
    ]);
  });

  it('⭐ a cancelled question files nothing, and says so', async () => {
    const r = await apply(iffy, { ad: '3' }, ['constable', CANCEL]);
    expect(r.refusals).toEqual([new Refusal('hiring-cancelled')]);
    expect(rows()).toEqual([]);
  });

  it("two ads with one title: refused, numbered, with who posted each", async () => {
    const r = await apply(iffy, { ad: "moderators' guild" }, []);
    expect(r.refusals).toEqual([
      new Refusal('hiring-ad-ambiguous', {
        what: "moderators' guild",
        ads: "2  Moderators' Guild — by the testbed chandlery; 3  Moderators' Guild — by the Moderators' Guild",
      }),
    ]);
    expect(r.asked).toEqual([]);
  });

  it('already applied: refused before any question', async () => {
    await apply(iffy, { ad: '3' }, ['constable', 'yes', '']);
    const r = await apply(iffy, { ad: '3' }, []);
    expect(r.refusals).toEqual([{ ok: false, reason: 'hiring-already-applied', facts: { ad: "Moderators' Guild" } }]);
    expect(r.asked).toEqual([]);
  });

  it("⭐ the legacy form at a guild-hired seat points to the guild", async () => {
    const r = await apply(bea, { position: 'constable', organization: EMPLOYER }, []);
    expect(r.refusals.map((x) => x.reason)).toEqual(['hiring-through-guild']);
  });
});

/* ───────────────────────── the rows say the transcript ───────────────────────── */

describe("the reason rows word the transcript's lines", () => {
  it('every hiring row parses — its facts declared, its words compiling', () => {
    const dir = fileURLToPath(new URL('../../../../../../content/platform/content/reasons/', import.meta.url));
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /(^|\/)hiring-[^/]*\.yaml$/.test(f));
    expect(files.length).toBeGreaterThan(15);
    for (const f of files) {
      const data = parseYaml(readFileSync(`${dir}${f}`, 'utf8')) as Record<string, unknown>;
      expect(() => makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${f.slice(0, -5)}`), f).not.toThrow();
    }
  });


  it('⭐ the guild pointer, the already-applied refusal, the not-a-member refusal', () => {
    expect(
      wordRow('hiring-through-guild', {
        position: 'constable',
        organization: 'the Constabulary',
        guild: "the Moderators' Guild",
        ad: "Moderators' Guild",
      }),
    ).toBe(
      "Constable at the Constabulary hires members of the Moderators' Guild — apply to join: Moderators' Guild (`job ads` shows its number).",
    );
    expect(wordRow('hiring-already-applied', { ad: "Moderators' Guild" })).toBe(
      "You've already applied through Moderators' Guild — `job application` shows it.",
    );
    expect(
      wordRow('hiring-not-member', {
        who: 'Bea',
        position: 'constable',
        organization: 'the Constabulary',
        guild: "the Moderators' Guild",
      }),
    ).toBe("Bea can't be constable at the Constabulary: it hires members of the Moderators' Guild.");
    expect(wordRow('hiring-through-ad', { position: 'hand', organization: 'the chandlery', ads: '"Shop hands"' })).toBe(
      'Hand at the chandlery is reviewed — apply through "Shop hands" (`job ads` shows its number).',
    );
    expect(wordRow('hiring-nothing-waiting', {})).toBe('You have no application waiting.');
  });
});

/* ───────────────────────── the question, as put ───────────────────────── */

describe('Question.promptLine — the transcript\'s three shapes', () => {
  it('any-of, yes/no, and optional', () => {
    expect(
      new Question({ ask: 'What would you like to do?', kind: 'any-of', choices: ['constable', 'the floor'] }).promptLine(),
    ).toBe('What would you like to do? (any of: constable, the floor)');
    expect(new Question({ ask: 'Are you 18 or over?', kind: 'yes-no' }).promptLine()).toBe('Are you 18 or over? (yes/no)');
    expect(new Question({ ask: 'Off-platform handles (Twitch, Discord, YouTube)', optional: true }).promptLine()).toBe(
      'Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.',
    );
  });
});
