/**
 * ⭐⭐ **One guild list — the roll is the membership** (paths W3c, owner
 * rulings 1+2 after Stage 1).
 *
 * A seat that names its `roll:` keeps no record of its own: whoever is on
 * the group holds it — put there by `group add` or by admission through
 * the ad — and every read of who holds it answers from the group: the
 * person's seats, the employer's `requires.member`, the roster, the books.
 * Admission writes no `Employment`; quitting takes you off the group; a
 * stale record at the seat is never counted.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import { EmployedMixin } from '../Employed';
import { NamedMixin } from '../../description/Named';
import { ContainableMixin } from '../../spatial/Containable';
import OrganizationRow from '../../../platform/idea/Organization';
import { StuffApi } from '../../../api/stuff';
import { EmploymentApi } from '../../../api/employment';
import { CompactApi } from '../../../api/compact';
import { PlayerApi } from '../../../api/player';
import { GroupApi } from '../../../api/group';
import { Template } from '../../stuff/Template';
import { DiagnosticApi } from '../../../api/diagnostics';
import { MessageApi } from '../../../api/message';
import { CommandApi } from '../../../api/command';
import { SocialApi } from '../../../api/social';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { Document } from '../../persistence/Document';
import type { Stuff } from '../../stuff/Stuff';
import { asModule, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installKeptFake } from '../../document/__tests__/kept-fake';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

class Person extends EmployedMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'HiringRollPerson';
}

const GUILD = '/stuff/idea/Organization/test-roll-guild';
const ROLL = `${GUILD}/members`;
const EMPLOYER = '/stuff/idea/Organization/test-roll-constabulary';
const IFFY = '/platform/agent/Avatar/iffy';
const BEA = '/platform/agent/Avatar/bea';

let guild: OrganizationRow;
let employer: OrganizationRow;
let iffy: Person;
let bea: Person;
let founder: Person;

/** The group's one list, in memory — the only place a member is kept. */
let onRoll: Set<string>;

function person(name: string, path: string): Person {
  const p = makeStuffAtPath(() => new Person(), path);
  p.setName(name);
  return p;
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

beforeEach(() => {
  StuffApi.clearAll();
  const save = vi.fn(async () => 'x');
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find: vi.fn(async () => []), findById: vi.fn(async () => null), delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  installKeptFake();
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
      roll: ROLL,
      hiredBy: [{ organization: EMPLOYER, position: 'constable' }],
    },
  ] as never;
  employer = makeStuffAtPath(() => new OrganizationRow(), EMPLOYER);
  employer.name = 'the Constabulary';
  employer.appointingAuthority = { kind: 'office', office: 'high-constable' } as never;
  employer.positions = [
    { key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, headcount: 5, hiring: 'members', requires: { member: GUILD } },
  ] as never;
  iffy = person('Iffy', IFFY);
  bea = person('Bea', BEA);
  founder = person('Bobalu', '/platform/agent/Avatar/founder');

  onRoll = new Set();
  vi.spyOn(GroupApi, 'isMember').mockImplementation(async (key, ref) => ref === ROLL && onRoll.has(key));
  vi.spyOn(GroupApi, 'rollOf').mockImplementation(async (path) => (path === ROLL ? [...onRoll] : []));
  vi.spyOn(GroupApi, 'ensureMember').mockImplementation(async (path, key) => {
    if (path !== ROLL || onRoll.has(key)) return false;
    onRoll.add(key);
    return true;
  });
  vi.spyOn(GroupApi, 'dropMember').mockImplementation(async (path, key) => path === ROLL && onRoll.delete(key));
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s) => s === founder);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s instanceof Person) as never);
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => (id === 'iffy' ? 'Iffy' : id === 'bea' ? 'Bea' : null));
  vi.spyOn(SocialApi, 'message').mockResolvedValue(undefined);
  vi.spyOn(CommandApi, 'wordReason').mockResolvedValue({ line: 'told', topic: 'system' } as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = () => b;
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('an organization writes only the rolls under its own path', () => {
  it('⭐ …nor is a foreign roll read from the person\'s side: what they are on is found by climbing from the group', async () => {
    vi.spyOn(Template, 'findByPath').mockImplementation((async (path: string) => (path === GUILD ? {} : null)) as never);
    vi.spyOn(StuffApi, 'classForRef').mockResolvedValue(OrganizationRow as never);
    const foreign = '/platform/groups/wizards';
    vi.spyOn(GroupApi, 'groupsOf').mockResolvedValue([{ path: ROLL, members: [IFFY] }, { path: foreign, members: [IFFY] }] as never);
    const seat = { key: 'member', label: 'a member', noun: 'member', wageRate: 0, membership: true };
    guild.positions = [{ ...seat, roll: ROLL }] as never;
    expect(await iffy.getMemberships()).toEqual([{ organization: GUILD, position: 'member' }]);
    guild.positions = [{ ...seat, roll: foreign }] as never;
    expect(await iffy.getMemberships()).toEqual([]);
  });

  it.each(['/platform/groups/wizards', '/stuff/idea/Organization/test-roll-guild-two/members', `${GUILD}/../elsewhere`, GUILD])(
    '⭐ a seat naming %s admits nobody and strikes nobody',
    async (foreign) => {
      vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
      guild.appointingAuthority = { kind: 'entity', path: IFFY } as never;
      guild.positions = [{ key: 'member', label: 'a member', noun: 'member', wageRate: 0, membership: true, roll: foreign }] as never;
      await as(iffy, () => guild.appoint(iffy as never, 'member')).catch(() => undefined);
      await as(iffy, () => guild.dismiss(bea as never)).catch(() => undefined);
      expect(GroupApi.ensureMember).not.toHaveBeenCalled();
      expect(GroupApi.dropMember).not.toHaveBeenCalled();
      // …and its roll is not read through the seat either.
      vi.mocked(GroupApi.isMember).mockResolvedValue(true);
      vi.mocked(GroupApi.rollOf).mockResolvedValue([BEA]);
      expect(await guild.seatsOf(bea as never)).toEqual([]);
      expect(await asModule('/platform/idea/api/VoteLogic#VoteLogic', () => EmploymentApi.rollOf(GUILD, 'member'))).toEqual([]);
    },
  );
});

describe('one guild list — the group is who holds a seat that names its roll (paths W3c)', () => {
  it('⭐ put on the group by its pen alone (no hire, no record), a person is a member everywhere', async () => {
    onRoll.add(IFFY); // `group add` — the pen's write, nothing else
    expect(iffy.getEmployment(GUILD)).toBeUndefined();
    expect((await guild.seatsOf(iffy as never)).map((p) => p.key)).toEqual(['member']);
    // The employer that hires from the guild reads the group.
    expect(await employer.requirementRefusal(iffy, 'constable')).toBeNull();
    expect(await employer.requirementRefusal(bea, 'constable')).toMatchObject({ ok: false, kind: 'member' });
    // A member reads the books; a stranger does not.
    expect(await guild.opensBooksTo(iffy)).toBe(true);
    expect(await guild.opensBooksTo(bea)).toBe(false);
    // Already a member: the guild says so before anything else.
    expect(await guild.considerApplicant(iffy, 'member')).toEqual({ ok: false, kind: 'already-held' });
  });

  it('⭐ the roster lists the group — however each came on — and reads it off the group', async () => {
    onRoll.add(IFFY);
    onRoll.add(BEA);
    const r = await as(founder, () => EmploymentApi.rosterOf(GUILD));
    expect(r.ok && r.members?.people.map((m) => m.name)).toEqual(['Iffy', 'Bea']);
    expect(GroupApi.rollOf).toHaveBeenCalledWith(ROLL);
  });

  it('⭐ admission through the ad writes NO record: it puts the person on the group', async () => {
    const verdict = await as(founder, () => guild.appoint(bea as never, 'member'));
    expect(verdict.ok).toBe(true);
    expect(verdict.ok && verdict.employment).toBeNull();
    expect(bea.getEmployment(GUILD)).toBeUndefined();
    expect(onRoll.has(BEA)).toBe(true);
    expect((await guild.seatsOf(bea as never)).map((p) => p.key)).toEqual(['member']);
  });

  it('⭐ quitting takes you off the group — and so off everything that reads it', async () => {
    onRoll.add(IFFY);
    await as(iffy, () => iffy.quitJob(GUILD));
    expect(onRoll.has(IFFY)).toBe(false);
    expect(await guild.seatsOf(iffy as never)).toEqual([]);
    expect(await employer.requirementRefusal(iffy, 'constable')).toMatchObject({ ok: false, kind: 'member' });
  });

  it('⭐ removed from the group by its pen, a person is gone everywhere — there is no second place to be removed from', async () => {
    onRoll.add(IFFY);
    onRoll.delete(IFFY); // `group remove`
    expect(await guild.seatsOf(iffy as never)).toEqual([]);
    expect(await guild.opensBooksTo(iffy)).toBe(false);
  });

  it('⚠ a record at a roll seat is never counted: the group is the only list', async () => {
    // A record at the seat (nothing writes one now; written here through the
    // persisted field, the Hydrator's door) is not a member.
    (iffy as unknown as { employments: unknown }).employments = [
      { organizationPath: GUILD, positionKey: 'member', status: 'employed', hiredAt: 0, onShiftSince: null },
    ];
    expect(iffy.getEmployment(GUILD)?.positionKey).toBe('member');
    expect(guild.holdersOf('member')).toEqual([]);
    expect(await guild.seatsOf(iffy as never)).toEqual([]);
  });

  it('⚠ no code path keeps a second member list: the holder reads skip a roll seat by construction', () => {
    const src = readFileSync(fileURLToPath(new URL('../../../platform/idea/api/EmploymentLogic.ts', import.meta.url)), 'utf8');
    // The one sync holder read drops every seat that names its roll …
    expect(src).toMatch(/const rolls = new Set\(organization\.getPositions\(\)\.filter\(\(p\) => p\.roll !== undefined\)/);
    // … and a hire at one writes the group, never `organization.hire`.
    const hire = src.slice(src.indexOf('async function hireImpl('), src.indexOf('async function issueOnJoiningImpl('));
    expect(hire.indexOf('GroupApi.ensureMember(roll')).toBeGreaterThan(-1);
    expect(hire.indexOf('GroupApi.ensureMember(roll')).toBeLessThan(hire.indexOf('organization.hire('));
  });
});
