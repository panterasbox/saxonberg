/**
 * ⭐⭐ **The seat says how it is filled** (hiring W1 — D2, D3, D6, D8).
 *
 * What a row may author and what it refuses (every coercion THROWS on a
 * malformed value — a typo is not a seat that hires nobody), the mode a
 * seat is filled in over every authority kind, the `requires.member`
 * half of the applicant check, the ad and its questions, and the D8
 * agreement at the act: a job counts on an ad only when its seat names
 * the ad back.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import { EmployedMixin } from '../Employed';
import { Position, type PositionData } from '../Position';
import { Question } from '../Question';
import { Ad } from '../Ad';
import OrganizationRow from '../../../platform/idea/Organization';
import BusinessEntity from '../../../platform/idea/Business';
import { StuffApi } from '../../../api/stuff';
import { EmploymentApi } from '../../../api/employment';
import { DocumentApi } from '../../../api/document';
import type { StoredDocument } from '../../document/StoredDocument';
import type { PrincipalRef } from '../Authority';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

class Person extends EmployedMixin(Idea) {
  static _mixinName = 'HiringSeatPerson';
}

const GUILD = '/stuff/idea/Organization/test-guild';
const SHOP = '/stuff/idea/Business/test-shop';
const OTHER = '/stuff/idea/Business/test-other';
const AD = '/test/ads/shop-hands';
const IFFY = '/platform/agent/Avatar/iffy';

const seat = (extra: Partial<PositionData> & Record<string, unknown> = {}): Partial<PositionData> =>
  ({ key: 'hand', label: 'hauling', wageRate: 0, ...extra }) as Partial<PositionData>;

beforeEach(() => StuffApi.clearAll());
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/* ───────────────────────── the seat's new fields ───────────────────────── */

describe('Position — how a seat is filled (D3)', () => {
  it('reads each hiring mode and refuses any other word', () => {
    expect(Position.fromData(seat({ hiring: 'reviewed' })).hiring).toBe('reviewed');
    expect(Position.fromData(seat({ hiring: 'on-the-spot' })).hiring).toBe('on-the-spot');
    expect(
      Position.fromData(seat({ hiring: 'members', requires: { member: GUILD } })).hiring,
    ).toBe('members');
    expect(Position.fromData(seat()).hiring).toBeUndefined();
    expect(() => Position.fromData(seat({ hiring: 'interview' as never }))).toThrow(/Position.hiring/);
    expect(() => Position.of(seat({ hiring: 'interview' as never }) as PositionData)).toThrow(/Position.hiring/);
  });

  it('⚠ `hiring: members` with no guild named THROWS', () => {
    expect(() => Position.fromData(seat({ hiring: 'members' }))).toThrow(/names no guild/);
    expect(() => Position.of(seat({ hiring: 'members' }) as PositionData)).toThrow(/names no guild/);
  });

  it('`requires.member` is an organization path, and the vocabulary is still closed', () => {
    expect(Position.fromData(seat({ requires: { member: GUILD } })).requires).toEqual({ member: GUILD });
    expect(() => Position.fromData(seat({ requires: { member: 'the guild' } as never }))).toThrow(
      /requires.member/,
    );
    expect(() => Position.fromData(seat({ requires: { member: 7 } as never }))).toThrow(/requires.member/);
    expect(() => Position.fromData(seat({ requires: { renown: 3 } as never }))).toThrow(/not a hiring criterion/);
  });

  it('`ads` is a list of document paths', () => {
    expect(Position.fromData(seat({ ads: [AD] })).ads).toEqual([AD]);
    expect(Position.fromData(seat()).ads).toEqual([]);
    expect(() => Position.fromData(seat({ ads: AD as never }))).toThrow(/Position.ads/);
    expect(() => Position.fromData(seat({ ads: ['shop-hands'] }))).toThrow(/Position.ads\[0\]/);
    expect(() => Position.fromData(seat({ ads: [''] }))).toThrow(/Position.ads\[0\]/);
  });

  it('`questions` are Questions, and a malformed one THROWS', () => {
    const p = Position.fromData(seat({ questions: [{ ask: 'Can you lift a sack?', kind: 'yes-no' }] }));
    expect(p.questions.map((q) => q.ask)).toEqual(['Can you lift a sack?']);
    expect(() => Position.fromData(seat({ questions: [{ kind: 'yes-no' }] as never }))).toThrow(/ask/);
    expect(() => Position.fromData(seat({ questions: 'why?' as never }))).toThrow(/Position.questions/);
  });

  it('`membership` is a boolean', () => {
    expect(Position.fromData(seat({ membership: true })).membership).toBe(true);
    expect(Position.fromData(seat()).membership).toBe(false);
    expect(() => Position.fromData(seat({ membership: 'yes' as never }))).toThrow(/Position.membership/);
  });

  it('⚠ `hiredBy` rides a membership seat only, and each entry is { organization, position }', () => {
    const entry = { organization: SHOP, position: 'hand' };
    expect(Position.fromData(seat({ membership: true, hiredBy: [entry] })).hiredBy).toEqual([entry]);
    expect(() => Position.fromData(seat({ hiredBy: [entry] }))).toThrow(/membership: true/);
    expect(() =>
      Position.fromData(seat({ membership: true, hiredBy: [{ organization: SHOP }] as never })),
    ).toThrow(/hiredBy\[0\]/);
    expect(() =>
      Position.fromData(seat({ membership: true, hiredBy: [{ ...entry, wage: 3 }] as never })),
    ).toThrow(/hiredBy\[0\]/);
  });

  it('round-trips every new field, and leaves a legacy seat byte-identical', () => {
    const data = {
      key: 'member',
      label: 'a member',
      wageRate: 0,
      hiring: 'reviewed',
      ads: [AD],
      questions: [{ ask: 'Why?', optional: true }],
      membership: true,
      hiredBy: [{ organization: SHOP, position: 'hand' }],
    } as PositionData;
    expect(Position.fromData(data).serialize()).toEqual(data);
    const legacy = { key: 'hand', label: 'hauling', wageRate: 4 };
    expect(Position.fromData(legacy).serialize()).toEqual(legacy);
  });
});

/* ───────────────────────── the question ───────────────────────── */

describe('Question — one prompt that checks its own answer', () => {
  it('text takes anything but nothing; optional takes nothing too', () => {
    const q = new Question({ ask: 'Why do you want to?' });
    expect(q.kind).toBe('text');
    expect(q.accept('  to help  ')).toEqual({ ok: true, value: 'to help' });
    expect(q.accept('   ')).toEqual({ ok: false, kind: 'empty' });
    expect(new Question({ ask: 'Handles?', optional: true }).accept('')).toEqual({ ok: true, value: '' });
  });

  it('yes-no takes yes, no, y, n — and nothing else', () => {
    const q = new Question({ ask: 'Are you 18 or over?', kind: 'yes-no' });
    expect(q.accept('Yes')).toEqual({ ok: true, value: 'yes' });
    expect(q.accept('n')).toEqual({ ok: true, value: 'no' });
    expect(q.accept('maybe')).toEqual({ ok: false, kind: 'not-yes-no' });
  });

  it('any-of keeps the authored spelling, drops repeats, and names what is not a choice', () => {
    const q = new Question({
      ask: 'What would you like to do?',
      kind: 'any-of',
      choices: ['constable', 'show moderator', 'the Post', 'the floor'],
    });
    expect(q.accept('constable, Show Moderator, constable')).toEqual({
      ok: true,
      value: 'constable, show moderator',
    });
    expect(q.accept('the post, the floor')).toEqual({ ok: true, value: 'the Post, the floor' });
    expect(q.accept('constable, sheriff')).toEqual({ ok: false, kind: 'not-a-choice', words: ['sheriff'] });
    expect(q.accept(' , ')).toEqual({ ok: true, value: '' });
  });

  it('⚠ a malformed question THROWS', () => {
    expect(() => new Question(null)).toThrow();
    expect(() => new Question({ ask: '' })).toThrow(/ask/);
    expect(() => new Question({ ask: 'x', kind: 'essay' })).toThrow(/kind/);
    expect(() => new Question({ ask: 'x', kind: 'any-of' })).toThrow(/choices/);
    expect(() => new Question({ ask: 'x', kind: 'any-of', choices: ['a, b'] })).toThrow(/comma/);
    expect(() => new Question({ ask: 'x', kind: 'any-of', choices: ['a', 'A'] })).toThrow(/twice/);
    expect(() => new Question({ ask: 'x', choices: ['a'] })).toThrow(/only an any-of/);
    expect(() => new Question({ ask: 'x', optional: 'yes' })).toThrow(/optional/);
    expect(() => new Question({ ask: 'x', prompt: 'y' })).toThrow(/unknown field/);
  });
});

/* ───────────────────────── the ad ───────────────────────── */

const adData = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  title: 'Shop hands',
  lines: ['Hauling and sweeping.'],
  questions: [{ ask: 'Why do you want to?' }],
  postedBy: SHOP,
  jobs: [{ organization: SHOP, position: 'hand' }],
  ...extra,
});

describe('Ad — the form a seat is applied for through (D2)', () => {
  it('reads a well-formed ad', () => {
    const ad = new Ad(AD, adData());
    expect(ad.title).toBe('Shop hands');
    expect(ad.jobs()).toEqual([{ organization: SHOP, position: 'hand' }]);
    expect(ad.readFromAnywhere()).toBe(false);
    expect(new Ad(AD, adData({ realm: 'ooc' })).readFromAnywhere()).toBe(true);
    expect(() => new Ad(AD, adData({ realm: 'world' }))).toThrow(/realm 'world'/);
  });

  it('⚠ a malformed ad THROWS', () => {
    expect(() => new Ad('shop-hands', adData())).toThrow(/document path/);
    expect(() => new Ad(AD, adData({ title: '' }))).toThrow(/title/);
    expect(() => new Ad(AD, adData({ postedBy: 'the shop' }))).toThrow(/postedBy/);
    expect(() => new Ad(AD, adData({ jobs: [] }))).toThrow(/at least one job/);
    expect(() => new Ad(AD, adData({ jobs: [{ organization: SHOP }] }))).toThrow(/jobs\[0\]/);
    expect(() =>
      new Ad(AD, adData({ jobs: [{ organization: SHOP, position: 'hand' }, { organization: SHOP, position: 'hand' }] })),
    ).toThrow(/twice/);
    expect(() => new Ad(AD, adData({ realm: 'everywhere' }))).toThrow(/realm/);
    expect(() => new Ad(AD, adData({ lines: 'one line' }))).toThrow(/lines/);
    expect(() => new Ad(AD, adData({ questions: [{ kind: 'text' }] }))).toThrow(/ask/);
  });

  it('asks the shared questions, then each ticked seat’s supplements — each ONCE', () => {
    const ad = new Ad(AD, adData());
    const lift = { ask: 'Can you lift a sack?', kind: 'yes-no' as const };
    const a = Position.fromData(seat({ questions: [lift] }));
    const b = Position.fromData(seat({ key: 'porter', questions: [lift, { ask: 'Own a cart?' }] }));
    expect(ad.questionsFor([a, b]).map((q) => q.ask)).toEqual([
      'Why do you want to?',
      'Can you lift a sack?',
      'Own a cart?',
    ]);
    expect(ad.questionsFor().map((q) => q.ask)).toEqual(['Why do you want to?']);
  });

  it('validates the answers in order, keeps each beside its question, and names the first that fails', () => {
    const ad = new Ad(AD, adData());
    const a = Position.fromData(seat({ questions: [{ ask: 'Can you lift a sack?', kind: 'yes-no' }] }));
    expect(ad.validate(['to earn', 'y'], [a])).toEqual({
      ok: true,
      answers: [
        { ask: 'Why do you want to?', answer: 'to earn' },
        { ask: 'Can you lift a sack?', answer: 'yes' },
      ],
    });
    const bad = ad.validate(['to earn', 'perhaps'], [a]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.at).toBe(1);
      expect(bad.answer).toEqual({ ok: false, kind: 'not-yes-no' });
    }
    // ⚠ The wrong number of answers is the asking code's mistake.
    expect(() => ad.validate(['to earn'], [a])).toThrow(/1 answer\(s\) for 2/);
  });
});

/* ───────────────────────── the mode, by authority ───────────────────────── */

function org(path: string, authority: PrincipalRef | string | null, positions: Partial<PositionData>[]): OrganizationRow {
  const o = makeStuffAtPath(() => new OrganizationRow(), path);
  o.appointingAuthority = authority;
  o.positions = positions as PositionData[];
  return o;
}

describe('OrganizationMixin.hiringModeOf — reviewed by default where a person appoints (D6)', () => {
  const cases: Array<[string, PrincipalRef | string | null, 'reviewed' | 'on-the-spot']> = [
    ['nothing authored', null, 'on-the-spot'],
    ['an NPC proprietor (entity)', { kind: 'entity', path: '/test/npc/dave' }, 'on-the-spot'],
    ['a legacy bare proprietor path', '/test/npc/dave', 'on-the-spot'],
    ['a player (entity on an avatar identity)', { kind: 'entity', path: IFFY }, 'reviewed'],
    ['an office', { kind: 'office', office: 'prime-minister' }, 'reviewed'],
    ['a government seat', { kind: 'seat', government: 'terminus-city', seat: 'magistrate' }, 'reviewed'],
    ['a committee', { kind: 'committee', parcel: '/test/parcel' }, 'reviewed'],
    ['owners', { kind: 'owners' }, 'reviewed'],
  ];
  for (const [what, authority, mode] of cases) {
    it(`${what} → ${mode}`, () => {
      expect(org(SHOP, authority, [seat()]).hiringModeOf('hand')).toBe(mode);
    });
  }

  it('a stated `hiring` wins over the default, both ways', () => {
    expect(org(SHOP, { kind: 'office', office: 'pm' }, [seat({ hiring: 'on-the-spot' })]).hiringModeOf('hand')).toBe(
      'on-the-spot',
    );
    StuffApi.clearAll();
    expect(org(SHOP, { kind: 'entity', path: '/npc/dave' }, [seat({ hiring: 'reviewed' })]).hiringModeOf('hand')).toBe(
      'reviewed',
    );
    StuffApi.clearAll();
    expect(
      org(SHOP, { kind: 'office', office: 'minister-of-trade' }, [seat({ hiring: 'members', requires: { member: GUILD } })]).hiringModeOf('hand'),
    ).toBe('members');
  });

  it('a seat not on the chart has no mode', () => {
    expect(org(SHOP, null, [seat()]).hiringModeOf('cook')).toBeNull();
  });
});

/* ───────────────────────── the guild ───────────────────────── */

describe('the guild — a membership seat, its employers, its reviewer', () => {
  it('membershipSeat / hiringEmployers / reviewerWords (G17)', () => {
    const hiredBy = [{ organization: SHOP, position: 'hand' }];
    const guild = org(GUILD, { kind: 'office', office: 'guild-master' }, [
      seat({ key: 'treasurer' }),
      seat({ key: 'member', membership: true, hiredBy }),
    ]);
    expect(guild.membershipSeat()?.key).toBe('member');
    expect(guild.hiringEmployers()).toEqual(hiredBy);
    expect(guild.reviewerWords()).toBe('the guild master');
    const shop = org(SHOP, { kind: 'office', office: 'minister-of-trade' }, [seat()]);
    expect(shop.membershipSeat()).toBeUndefined();
    expect(shop.hiringEmployers()).toEqual([]);
    expect(shop.reviewerWords()).toBe('the owner');
  });

  it('B-D1 — an organization may say one line about itself, and only one', () => {
    const guild = org(GUILD, null, []);
    expect(guild.getDescription()).toBe('');
    guild.setDescription('  a private guild ');
    expect(guild.getDescription()).toBe('a private guild');
    expect(() => guild.setDescription('two\nlines')).toThrow(/one line/);
    expect(() => guild.setDescription(3 as never)).toThrow(/description/);
  });
});

describe('OrganizationMixin.requirementRefusal — membership of a guild (D3)', () => {
  function person(records: Array<{ organizationPath: string; positionKey: string; status: string }>): Person {
    const p = makeStuffAtPath(() => new Person(), IFFY);
    p.employments = records.map((r) => ({ ...r, hiredAt: 0, onShiftSince: null })) as never;
    return p;
  }
  const setup = (): OrganizationRow => {
    org(GUILD, { kind: 'office', office: 'guild-master' }, [seat({ key: 'treasurer' }), seat({ key: 'member', membership: true })]);
    return org(SHOP, { kind: 'office', office: 'minister-of-trade' }, [seat({ hiring: 'members', requires: { member: GUILD } }), seat({ key: 'sweeper' })]);
  };

  it('refuses a person who holds no seat at the guild, naming the guild', async () => {
    const shop = setup();
    await expect(shop.requirementRefusal(person([]), 'hand')).resolves.toEqual({
      ok: false,
      kind: 'member',
      organization: GUILD,
      // W2: the guild's name rides with it, for the refusal's words.
      guild: expect.any(String),
    });
  });

  it('⚠ a seat at the guild that is NOT the membership seat is not membership', async () => {
    const shop = setup();
    const p = person([{ organizationPath: GUILD, positionKey: 'treasurer', status: 'employed' }]);
    await expect(shop.requirementRefusal(p, 'hand')).resolves.toMatchObject({ kind: 'member' });
  });

  it('an exited membership is no membership', async () => {
    const shop = setup();
    const p = person([{ organizationPath: GUILD, positionKey: 'member', status: 'quit' }]);
    await expect(shop.requirementRefusal(p, 'hand')).resolves.toMatchObject({ kind: 'member' });
  });

  it('passes a member, and a seat that asks nothing asks nothing', async () => {
    const shop = setup();
    const p = person([{ organizationPath: GUILD, positionKey: 'member', status: 'employed' }]);
    await expect(shop.requirementRefusal(p, 'hand')).resolves.toBeNull();
    await expect(shop.requirementRefusal(person([]), 'sweeper')).resolves.toBeNull();
  });

  it('considerApplicant asks it as its `requires` half', async () => {
    const shop = setup();
    shop.positions = [seat({ headcount: 1, hiring: 'members', requires: { member: GUILD } })] as PositionData[];
    await expect(shop.considerApplicant(person([]), 'hand')).resolves.toMatchObject({ ok: false, kind: 'member' });
  });
});

/* ───────────────────────── jobsOf — the D8 agreement ───────────────────────── */

describe('EmploymentApi.jobsOf — a job is on an ad only when its seat names the ad back (D8)', () => {
  function stubAd(data: Record<string, unknown> | null, kind = 'ad'): void {
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) =>
      data === null || path !== AD
        ? null
        : ({ getKind: () => kind, getData: () => data } as unknown as StoredDocument),
    );
  }

  it('keeps the agreed jobs and drops every one-sided claim', async () => {
    const shop = makeStuffAtPath(() => new BusinessEntity(), SHOP);
    shop.positions = [
      seat({ ads: [AD] }),
      seat({ key: 'porter' }), // the ad claims it; the seat never consented
    ] as PositionData[];
    const other = makeStuffAtPath(() => new BusinessEntity(), OTHER);
    other.positions = [seat({ ads: ['/test/ads/elsewhere'] })] as PositionData[];
    stubAd(
      adData({
        jobs: [
          { organization: SHOP, position: 'hand' },
          { organization: SHOP, position: 'porter' },
          { organization: SHOP, position: 'cook' }, // no such seat
          { organization: OTHER, position: 'hand' }, // names a different ad
          { organization: '/stuff/idea/Business/nowhere', position: 'hand' }, // no such row
        ],
      }),
    );
    vi.spyOn(StuffApi, 'singleton').mockImplementation(async (path: string) => {
      const live = StuffApi.findByTemplatePath(path);
      if (live) return live as never;
      throw new Error(`no row at ${path}`);
    });
    const jobs = await EmploymentApi.jobsOf(AD);
    expect(jobs?.map((j) => `${j.organizationPath}#${j.position.key}`)).toEqual([`${SHOP}#hand`]);
  });

  it('no ad at the path (or a document of another kind) → null; a malformed ad THROWS', async () => {
    stubAd(null);
    await expect(EmploymentApi.jobsOf(AD)).resolves.toBeNull();
    vi.restoreAllMocks();
    stubAd(adData(), 'release');
    await expect(EmploymentApi.jobsOf(AD)).resolves.toBeNull();
    vi.restoreAllMocks();
    stubAd(adData({ jobs: [] }));
    await expect(EmploymentApi.jobsOf(AD)).rejects.toThrow(/at least one job/);
  });
});
