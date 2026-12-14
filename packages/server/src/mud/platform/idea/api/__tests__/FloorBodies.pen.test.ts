/**
 * ⭐⭐ Bodies W10 — the pen and the authority of a body's own seat (bodies
 * plan D149, D150, D151; risk A, risk B):
 *
 * - `Authority.fromData` reads a `body-seat` (a body, a house, a required
 *   caretaker that is never itself a body seat) and nothing malformed;
 * - `holdsAuthority` on a `body-seat`: the seat's holder; while it is
 *   vacant, its caretaker; once it is held, the caretaker no longer;
 * - an organization a body's seat heads is outside the executive's
 *   override (D85's exemption, extended);
 * - ⭐ R1: a membership seat reads and does not write — the organization
 *   leg of the write test counts its STAFF (`employsAsStaff`), never its
 *   members, so a member of an organization-held body cannot write the
 *   body's declaration, while the seat's holder (or the caretaker while it
 *   is vacant) can.
 *
 * The census of `Organization.employs` callers (D149 — the write leg is
 * the only one that changed): `AccessRegistry.subjectHoldsOrganization`
 * (title — now `employsAsStaff`); `AccessRegistry.canWriteVenueRecord` (a
 * business's venue records — a business keeps no membership seat);
 * `Organization.opensBooksTo` (the READ rule — every seat, members
 * included); `CompactLogic` ×2 (a committee/press membership reading);
 * `Display` (a business screen); `DialogueConversation`;
 * `HouseDismissController` (whether the hand works here). None of the
 * others is a write of what the organization holds.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Authority, type PrincipalRef } from '../../../../lib/employment/Authority';
import OrganizationRow from '../../Organization';
import AccessRegistry from '../../registry/AccessRegistry';
import GroupRegistry from '../../registry/GroupRegistry';
import Avatar from '../../../agent/PrimaryAvatar';
import { AccessApi } from '../../../../api/access';
import { ParcelApi } from '../../../../api/parcel';
import { StuffApi } from '../../../../api/stuff';
import { PlayerApi } from '../../../../api/player';
import { CompactApi } from '../../../../api/compact';
import { EmploymentApi } from '../../../../api/employment';
import { FloorApi } from '../../../../api/floor';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { ProxyApi } from '../../../../api/proxy';
import { AccessLogic } from '../AccessLogic';
import { FloorLogic } from '../FloorLogic';
import { DocumentApi } from '../../../../api/document';
import { makeStuffAtPath, seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';

class OrganizationEntity extends OrganizationRow {
  static _mixinName = 'OrganizationEntity';
}

const BODY = '/world/testbed/assembly';
const ORG = '/world/testbed/idea/assembly';
const AVATAR = '/platform/agent/Avatar/';
const CARETAKER = `${AVATAR}kit-1`;
const SEAT: PrincipalRef = { kind: 'body-seat', body: BODY, house: 'members', caretaker: { kind: 'entity', path: CARETAKER } };

function avatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `${AVATAR}${playerId}`);
  av.setPlayerId(playerId);
  PlayerApi.registerAvatar(av);
  return av;
}

/** Who holds the body's seat, as `FloorApi.seatHolder` reads it: an identity path, or null while vacant. */
let seated: string | null;

beforeEach(() => {
  seated = null;
  vi.spyOn(FloorApi, 'seatHolder').mockImplementation(async () => seated);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  PlayerApi.clearAll();
});

describe('Authority.fromData — a body-seat (D150)', () => {
  it('reads a body, a house and its caretaker', () => {
    expect(
      Authority.fromData({ kind: 'body-seat', body: BODY, house: 'members', caretaker: { kind: 'office', office: 'clerk-of-the-courts' } }),
    ).toEqual({ kind: 'body-seat', body: BODY, house: 'members', caretaker: { kind: 'office', office: 'clerk-of-the-courts' } });
  });

  it('fails closed with no caretaker, a caretaker that is a body seat, or a malformed body or house', () => {
    expect(Authority.fromData({ kind: 'body-seat', body: BODY, house: 'members' })).toBeNull();
    expect(Authority.fromData({ kind: 'body-seat', body: BODY, house: 'members', caretaker: SEAT })).toBeNull();
    expect(Authority.fromData({ ...SEAT, body: 'assembly' })).toBeNull();
    expect(Authority.fromData({ ...SEAT, house: 'Members' })).toBeNull();
  });
});

describe('holdsAuthority — a body-seat (D150, G-B3)', () => {
  it('⭐ while the seat is vacant its caretaker acts; once it is held, its holder alone', async () => {
    const kit = avatar('kit-1');
    const wren = avatar('wren-1');
    await expect(EmploymentApi.holdsAuthority(kit, SEAT)).resolves.toBe(true);
    await expect(EmploymentApi.holdsAuthority(wren, SEAT)).resolves.toBe(false);
    seated = wren.getIdentityPath();
    await expect(EmploymentApi.holdsAuthority(wren, SEAT)).resolves.toBe(true);
    await expect(EmploymentApi.holdsAuthority(kit, SEAT)).resolves.toBe(false);
  });

  it("an organization a body's seat heads is outside the executive's override", async () => {
    const org = makeStuffAtPath(() => new OrganizationEntity(), ORG);
    org.appointingAuthority = SEAT;
    const pm = avatar('pm-1');
    vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => who === pm && office === 'prime-minister');
    await expect(org.hasProprietor(pm)).resolves.toBe(false);
    await expect(org.hasProprietor(avatar('kit-1'))).resolves.toBe(true);
  });
});

describe('⭐ R1 — a membership seat reads and does not write (D149)', () => {
  let org: OrganizationEntity;
  let member: Avatar;
  let clerk: Avatar;

  beforeEach(async () => {
    AccessApi._resetRegistryRefForReload();
    seedKernelContentStore();
    await makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry').onCreate();
    await makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry').onCreate();
    org = makeStuffAtPath(() => new OrganizationEntity(), ORG);
    org.appointingAuthority = SEAT;
    org.positions = [
      { key: 'member', label: 'a member', wageRate: 0, membership: true },
      { key: 'scribe', label: 'keeps the minutes', wageRate: 0 },
    ] as never;
    member = avatar('mo-1');
    clerk = avatar('sid-1');
    org.rosterSlots = [
      { positionKey: 'member', assignee: member.getIdentityPath() ?? '', schedule: [] },
      { positionKey: 'scribe', assignee: clerk.getIdentityPath() ?? '', schedule: [] },
    ];
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string) =>
      path === BODY || path.startsWith(`${BODY}/`) ? { kind: 'organization', templatePath: ORG } : null,
    );
  });

  afterEach(() => AccessApi._resetRegistryRefForReload());

  it('employs counts every seat; employsAsStaff not a membership seat', () => {
    expect(org.employs(member)).toBe(true);
    expect(org.employsAsStaff(member)).toBe(false);
    expect(org.employsAsStaff(clerk)).toBe(true);
  });

  it("⭐ a member cannot write the body's declaration, its rules or the organization's path; its staff can", async () => {
    for (const path of [BODY, `${BODY}/rules/charter`]) {
      await expect(AccessApi.canAtPath(member, 'write-document', path)).resolves.toBe(false);
      await expect(AccessApi.canAtPath(clerk, 'write-document', path)).resolves.toBe(true);
    }
  });

  it('⭐ the pen is the seat\'s: the caretaker while it is vacant, then the holder — and the caretaker no longer', async () => {
    const kit = avatar('kit-1');
    await expect(AccessApi.canAtPath(kit, 'write-document', BODY)).resolves.toBe(true);
    seated = member.getIdentityPath();
    await expect(AccessApi.canAtPath(member, 'write-document', BODY)).resolves.toBe(true);
    await expect(AccessApi.canAtPath(kit, 'write-document', BODY)).resolves.toBe(false);
  });

  it("a member still reads the organization's books (the read rule counts every seat)", async () => {
    await expect(org.opensBooksTo(member)).resolves.toBe(true);
  });

  it('⭐ D153: a claim\'s readers are set where the path has none, and never over one; members read, strangers do not', async () => {
    // The facade's own call into its logic (`ProxyApi.RAW_TARGET`, the sanctioned seam, rooted as the
    // facade roots it) — the facade's gate admits the installer alone, asserted last.
    const logic = (StuffApi.createSync(() => new AccessLogic()) as never as Record<symbol, AccessLogic>)[ProxyApi.RAW_TARGET]!;
    const asInstaller = (mode: 'private' | 'public'): Promise<void> =>
      ExecutionContextApi.runRoot(AccessApi, 'access.query', () => logic.setReadersForClaim(BODY, mode), { acting: { boundary: 'access' } });
    await asInstaller('private');
    expect((await AccessApi.readersOf(BODY)).mode).toBe('private');
    await asInstaller('public');
    expect((await AccessApi.readersOf(BODY)).mode).toBe('private');
    // `mayReadAs` is gated to its callers (D219): asked as the floor's logic asks it.
    const asFloor = <T>(fn: () => Promise<T>): Promise<T> =>
      ExecutionContextApi.runRoot(StuffApi.createSync(() => new FloorLogic()), 'test', fn, { acting: { system: 'test' } }) as Promise<T>;
    await expect(asFloor(() => AccessApi.mayReadAs(member, `${BODY}/bills/1`))).resolves.toBe(true);
    await expect(asFloor(() => AccessApi.mayReadAs(avatar('stranger-1'), `${BODY}/bills/1`))).resolves.toBe(false);
    await expect((async () => AccessApi.setReadersForClaim(BODY, 'public'))()).rejects.toThrow(/denied/);
  });

  it('⭐ at boot (the kinds not yet standing) a claim\'s readers wait, and the first read after they stand files them', async () => {
    const kinds = DocumentApi.kinds();
    const real = kinds.byName.bind(kinds);
    let standing = false;
    vi.spyOn(kinds, 'byName').mockImplementation((name: string) => (standing ? real(name) : null));
    const logic = (StuffApi.createSync(() => new AccessLogic()) as never as Record<symbol, AccessLogic>)[ProxyApi.RAW_TARGET]!;
    await ExecutionContextApi.runRoot(AccessApi, 'access.query', () => logic.setReadersForClaim(BODY, 'private'), { acting: { boundary: 'access' } });
    expect((await AccessApi.readersOf(BODY)).mode).toBe('public');
    standing = true;
    expect((await AccessApi.readersOf(BODY)).mode).toBe('private');
  });
});
