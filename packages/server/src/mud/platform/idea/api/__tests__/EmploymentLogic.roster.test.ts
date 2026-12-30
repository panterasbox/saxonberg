/**
 * ⭐ Who works where, what a house operates and whose it is, and what an
 * organization is called — tracked by the workers and the houses themselves
 * (sweep-2 K8, K9), never by a walk of the world.
 *
 *  - a hire is visible **immediately**, and so is an actor whose records
 *    arrive by assignment (the shape the applier and the persistence spine
 *    both land on);
 *  - an exit stays **in** the roster — `holdersByPosition` needs to see a
 *    terminal record in order to suppress the authored roster entry, so
 *    "everyone with a record" is the contract, not "everyone employed";
 *  - ⚠ somebody who is not loaded has not left (risk 4).
 *
 * Every step ends in a recount against the world (`recountTracked`).
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { BankingApi } from '../../../../api/banking';
import BusinessEntity from '../../Business';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { Idea } from '../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../api/stuff';
import { TrackedApi, type TrackedDeclaration } from '../../../../api/tracked';
import { recountTracked } from '../../../../api/__tests__/tracked-recount';
import { EmploymentLogic } from '../EmploymentLogic';
import { PersistableMixin } from '../../../../lib/persistence/Persistable';
import { makeStuffAtPath, withRootContext } from '../../../../lib/security/__tests__/test-setup';

const BUSINESS = '/test/roster/idea/business';
const BAR = '/test/roster/place/bar';
const DAVE = '/test/roster/agent/dave';
const TOLLA = '/test/roster/agent/tolla';
const KIT = '/test/roster/agent/kit';

class Worker extends EmployedMixin(Idea) {
  static _mixinName = 'Worker';
}

function seedBusiness(): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
  b.proprietorPath = DAVE;
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [
    { key: 'bartender', label: 'tending bar', wageRate: 12 },
  ];
  b.operatingLocations = [BAR];
  return b;
}

const seedWorker = (path: string): Worker =>
  makeStuffAtPath(() => new Worker(), path);

/** A worker whose record stands when they are not loaded (a player, a cast member with a home). */
class Resident extends PersistableMixin(EmployedMixin(Idea)) {
  static _mixinName = 'Resident';
}

/** A house that may close for good (a shipped one is seeded, and refuses). */
class Going extends BusinessEntity {
  public override canDestruct() {
    return { ok: true } as const;
  }
}

const LOGIC = '/platform/idea/api/EmploymentLogic#EmploymentLogic';
const under = (decl: TrackedDeclaration<never>, key: string): unknown[] => withRootContext(EmploymentLogic, 'test', () => [...TrackedApi.members(decl, key)]);
const roster = (key: string): string[] => (under(EmploymentLogic.ROSTER as never, key) as string[]).sort();
const houses = (key: string): string[] =>
  (under(EmploymentLogic.BUSINESSES as never, key) as BusinessEntity[]).map((b) => b.getIdentityPath() ?? '');
async function recount(): Promise<void> {
  for (const decl of [EmploymentLogic.ROSTER, EmploymentLogic.BUSINESSES, EmploymentLogic.ORGANIZATIONS]) {
    const a = await recountTracked(EmploymentLogic, decl);
    expect({ name: a.name, missing: a.missing, extra: a.extra }).toEqual({ name: a.name, missing: [], extra: 0 });
  }
}
const record = (positionKey: string, status = 'employed') => ({
  organizationPath: BUSINESS,
  positionKey,
  status: status as never,
  hiredAt: 0,
  onShiftSince: null,
});

describe('who works where', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('sees a hire immediately, with no re-derivation', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    // Read FIRST, so the memo is filled while the roster is empty — the
    // case a rebuild-on-miss would paper over.
    expect(EmploymentApi.employeesOf(BUSINESS)).toEqual([]);
    await biz.appoint(tolla, 'bartender');
    expect([...EmploymentApi.employeesOf(BUSINESS)]).toEqual([TOLLA]);
  });

  it('sees records that arrive by assignment (the hydrate/restore shape)', () => {
    seedBusiness();
    const kit = seedWorker(KIT);
    expect(EmploymentApi.employeesOf(BUSINESS)).toEqual([]);
    kit.employments = [
      {
        organizationPath: BUSINESS,
        positionKey: 'bartender',
        status: 'employed',
        hiredAt: 0,
        onShiftSince: null,
      },
    ];
    expect([...EmploymentApi.employeesOf(BUSINESS)]).toEqual([KIT]);
  });

  it('keeps an exit in the roster (the suppression signal)', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    await biz.appoint(tolla, 'bartender');
    await biz.dismiss(tolla);
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('fired');
    expect([...EmploymentApi.employeesOf(BUSINESS)]).toEqual([TOLLA]);
    expect(biz.holdersOf('bartender')).toEqual([]);
  });

  it('derives a cold roster from the index, not from the witness', async () => {
    // Nothing reads the roster until the end, so the witness has been a
    // no-op throughout and the answer can only have come from the cold
    // fill — which is exactly the state a reloaded singleton starts in,
    // and the reason the memo is never warmed at boot.
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    const kit = seedWorker(KIT);
    await biz.appoint(tolla, 'bartender');
    await biz.appoint(kit, 'bartender');
    expect([...EmploymentApi.employeesOf(BUSINESS)].sort()).toEqual(
      [KIT, TOLLA].sort(),
    );
  });

  it('answers an organization nobody works at with an empty roster', () => {
    seedBusiness();
    expect(EmploymentApi.employeesOf('/test/roster/idea/nobody')).toEqual([]);
    expect(EmploymentApi.employeesOf('')).toEqual([]);
  });

  it('reads through the organization itself', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    await biz.appoint(tolla, 'bartender');
    expect([...biz.employees()]).toEqual([TOLLA]);
  });

  it('⭐ by seat: held now, and not after the seat is left; a recount agrees at each step', async () => {
    const biz = seedBusiness();
    const tolla = seedWorker(TOLLA);
    await recount(); // warm: what follows is tracked, not found
    await biz.appoint(tolla, 'bartender');
    expect(roster(`${BUSINESS}#bartender`)).toEqual([TOLLA]);
    await recount();
    await biz.dismiss(tolla); // written in place, not through the setter
    expect(roster(`${BUSINESS}#bartender`)).toEqual([]);
    expect(roster(BUSINESS)).toEqual([TOLLA]);
    await recount();
  });

  it('⭐ somebody who is not loaded has not left: an unload keeps them, an end does not (risk 4)', async () => {
    const biz = seedBusiness();
    const resident = makeStuffAtPath(() => new Resident(), KIT);
    const passing = seedWorker(TOLLA);
    resident.setPersistenceKey(KIT);
    expect(resident.hasStandingRecord()).toBe(true);
    await recount();
    resident.employments = [record('bartender')];
    passing.employments = [record('bartender')];
    expect(roster(BUSINESS)).toEqual([KIT, TOLLA].sort());
    await StuffApi.destruct(resident);
    await StuffApi.destruct(passing);
    // The one whose record stands still works here; the reads that need a body skip them.
    expect(roster(BUSINESS)).toEqual([KIT]);
    expect(biz.holdersOf('bartender')).toEqual([]);
    // Loaded again, they are where they were.
    const back = makeStuffAtPath(() => new Resident(), KIT);
    back.employments = [record('bartender')];
    expect(biz.holdersOf('bartender')).toEqual([KIT]);
    await recount();
  });

  it('⭐ two hands of one kind share a name: one leaving is not the other\'s', async () => {
    seedBusiness();
    const one = seedWorker(TOLLA);
    const two = seedWorker(TOLLA);
    await recount();
    one.employments = [record('bartender')];
    expect(roster(BUSINESS)).toEqual([TOLLA]);
    two.employments = [];
    expect(roster(BUSINESS)).toEqual([TOLLA]);
    await StuffApi.destruct(two);
    expect(roster(BUSINESS)).toEqual([TOLLA]);
    await StuffApi.destruct(one);
    expect(roster(BUSINESS)).toEqual([]);
    await recount();
  });
});

describe('what a house operates, whose it is, and who may buy for it', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('⭐ follows a house standing up, being pointed elsewhere and going', async () => {
    await recount();
    expect(EmploymentApi.businessAt(BAR)).toBeNull();
    // Its fields are its row's, set before it is in the world.
    const biz = makeStuffAtPath(() => {
      const b = new Going();
      b.proprietorPath = DAVE;
      b.operatingLocations = [BAR];
      return b;
    }, BUSINESS);
    const dave = seedWorker(DAVE);
    expect(EmploymentApi.businessAt(BAR)?.stuffId).toBe(biz.stuffId);
    expect(EmploymentApi.businessOfProprietor(dave)?.stuffId).toBe(biz.stuffId);
    await recount();
    biz.setOperatingLocations(['/test/roster/place/cellar']);
    expect(EmploymentApi.businessAt(BAR)).toBeNull();
    expect(EmploymentApi.businessAt('/test/roster/place/cellar')?.stuffId).toBe(biz.stuffId);
    await recount();
    await StuffApi.destruct(biz);
    expect(houses('')).toEqual([]);
    expect(EmploymentApi.businessOfProprietor(dave)).toBeNull();
    await recount();
  });

  it('⭐ a hand buys for the house they hold a buying seat at — by record or by roster — and no other', async () => {
    const make = (path: string, over: Partial<BusinessEntity>): BusinessEntity =>
      makeStuffAtPath(() => {
        const b = new BusinessEntity();
        b.positions = [{ key: 'buyer', label: 'buying', wageRate: 0, purchases: true } as never];
        return Object.assign(b, over);
      }, path);
    const other = '/test/roster/idea/other';
    make(BUSINESS, { proprietorPath: DAVE });
    make(other, { rosterSlots: [{ positionKey: 'buyer', assignee: KIT, shift: [] }] as never });
    for (let i = 0; i < 20; i++) make(`/test/roster/idea/crowd-${i}`, { proprietorPath: `/test/roster/agent/nobody-${i}` });
    const kit = seedWorker(KIT);
    const tolla = seedWorker(TOLLA);
    const paths = async (who: Worker): Promise<string[]> => (await who.buysFor()).map((b) => b.getOrganizationPath());
    kit.employments = [record('buyer')];
    expect(await paths(kit)).toEqual([BUSINESS, other]);
    expect(await paths(tolla)).toEqual([]);
    expect(await paths(seedWorker(DAVE))).toEqual([BUSINESS]);
    kit.employments = [record('buyer', 'quit')];
    expect(await paths(kit)).toEqual([other]);
    await recount();
  });
});

describe('an organization is found by what it is called', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('⭐ a word, a word half typed, a plural, its key and the end of its path; and it follows a rename', async () => {
    const found = (asked: string): string | null => EmploymentApi.findOrganization(asked)?.getIdentityPath() ?? null;
    const guild = '/guild/test-weavers/organization';
    const org = makeStuffAtPath(() => {
      const b = new BusinessEntity();
      b.setName('The Broad Loaf Bakery');
      return b;
    }, guild);
    await recount();
    for (const asked of ['bakery', 'the bakery', 'bak', 'b', 'the broad loaf bakeries', 'Broad Loaf', '"the broad loaf bakery"', 'test-weavers', 'test weavers', 'test-weavers/organization']) {
      expect({ asked, found: found(asked) }).toEqual({ asked, found: guild });
    }
    expect(found('smithy')).toBeNull();
    org.setName('The Narrow Loom');
    expect(found('bakery')).toBeNull();
    expect(found('loom')).toBe(guild);
    await recount();
  });
});
