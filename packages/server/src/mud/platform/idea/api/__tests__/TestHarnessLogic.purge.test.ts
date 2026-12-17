/**
 * `TestHarnessApi.purgeTestLitter` — the wire purge (test-world-lifecycle
 * D4). Test litter is a `wire-` handle AND an `@e2e.local` email, never a
 * named survivor; a connected character is left and said; each owner
 * removes its own (offices, group seats, scaffold titles, business seats,
 * balances retired to the reserve), then the per-player rows, the account
 * and every link it held go. Every store and owner is stubbed: this proves the selection
 * and the order; the drive proves it against a world.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { TestHarnessApi } from '../../../../api/test-harness';
import { PersistApi } from '../../../../api/persist';
import { PlayerApi } from '../../../../api/player';
import { CompactApi } from '../../../../api/compact';
import { GroupApi } from '../../../../api/group';
import { ParcelApi } from '../../../../api/parcel';
import { BankingApi } from '../../../../api/banking';
import { Money } from '../../../../lib/banking/Money';
import { Collections } from '../../../../lib/persistence/Collections';
import { Group } from '../../../../lib/social/Group';
import { User } from '../../../../lib/identity/User';
import { AccountLink } from '../../../../lib/identity/AccountLink';

/** A Google link: its account, its name, its email (the handle). */
const profile = (userId: string, displayName: string, email: string) =>
  Object.assign(new AccountLink(), { userId, provider: 'google', externalId: `g-${userId}`, displayName, handle: email });
const user = (id: string, playerIds: string[]) =>
  Object.assign(new User(), { _id: id, playerIds });

let deleted: Array<{ collection: string; filter: Record<string, unknown> }>;
let removed: Array<{ collection: string; id: string }>;
let retired: Array<{ account: string; minor: number; reason: string }>;

beforeEach(() => {
  deleted = [];
  removed = [];
  retired = [];
  vi.spyOn(AccountLink, 'find').mockResolvedValue([
    profile('u1', 'wire-walker-a1-b2', 'wire_walker@e2e.local'),
    profile('u2', 'founder', 'founder@e2e.local'),
    profile('u3', 'wire-lookalike', 'someone@gmail.com'),
    profile('u4', 'alice', 'alice@e2e.local'),
  ] as never);
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => (id === 'u1' ? user('u1', ['p1']) : null)) as never);
  vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue([]);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(PlayerApi, 'loadAvatarForUser').mockResolvedValue(null);
  vi.spyOn(CompactApi, 'officeRoster').mockResolvedValue([
    { key: 'minister-of-trade', holderPlayerId: 'p1' },
    { key: 'central-bank-governor', holderPlayerId: null },
  ] as never);
  vi.spyOn(CompactApi, 'vacateOfficeForTest').mockResolvedValue(true);
  const fire = vi.fn();
  vi.spyOn(GroupApi, 'registry').mockResolvedValue({ managed: () => ({ fireChange: fire }) } as never);
  const committee = Object.assign(new Group(), { _id: 'grp', memberIds: ['/platform/agent/Avatar/p1'], memberRoles: ['member'] });
  vi.spyOn(committee, 'save').mockResolvedValue(undefined as never);
  vi.spyOn(Group, 'find').mockImplementation((async (q: { memberIds?: { $in?: string[] } }) =>
    q.memberIds?.$in?.includes('/platform/agent/Avatar/p1') ? [committee] : []) as never);
  vi.spyOn(ParcelApi, 'extentsHeldBy').mockImplementation(async (admits) =>
    (await admits({ kind: 'player', templatePath: '/platform/agent/Avatar/p1' })) ? ['/world/testbed/annex'] : []);
  vi.spyOn(ParcelApi, 'transfer').mockResolvedValue(null);
  vi.spyOn(BankingApi, 'accountIdsOf').mockImplementation(async (owner) =>
    owner === '/platform/agent/Avatar/p1' ? ['acct-p1'] : []);
  vi.spyOn(BankingApi, 'balanceOf').mockImplementation((id) =>
    Money.of(id === 'acct-p1' ? 250 : 0, BankingApi.compactCurrency()));
  vi.spyOn(BankingApi, 'retire').mockImplementation(async (account, amount, reason) => {
    retired.push({ account, minor: amount.minor, reason });
  });
  vi.spyOn(PersistApi, 'whenQuiet').mockResolvedValue(true);
  vi.spyOn(PersistApi, 'find').mockResolvedValue([]);
  vi.spyOn(PersistApi, 'deleteMany').mockImplementation(async (collection, filter) => {
    deleted.push({ collection, filter });
    return 1;
  });
  vi.spyOn(PersistApi, 'delete').mockImplementation(async (collection, id) => {
    removed.push({ collection, id });
  });
});
afterEach(() => vi.restoreAllMocks());

describe('testharness purge', () => {
  it('⭐ removes a wire- test character: office, seat, title, money, rows, account, links', async () => {
    const r = await TestHarnessApi.purgeTestLitter();
    expect(r.characters).toBe(1);
    expect(r.offices).toBe(1);
    expect(CompactApi.vacateOfficeForTest).toHaveBeenCalledWith('minister-of-trade');
    expect(r.seats).toBe(1);
    expect(r.titles).toBe(1);
    expect(ParcelApi.transfer).toHaveBeenCalledWith('/world/testbed/annex', { kind: 'group', name: 'testbed-annex' });
    expect(retired).toEqual([{ account: 'acct-p1', minor: 250, reason: 'wire purge' }]);
    expect(r.sunkMinor).toBe(250);
    expect(deleted.map((d) => d.collection)).toEqual(
      expect.arrayContaining([Collections.HolderSnapshots, Collections.PlayerFrames, Collections.Beliefs]),
    );
    const perPlayer = deleted.filter((d) => d.collection !== Collections.AccountLinks);
    expect(perPlayer.every((d) => JSON.stringify(Object.values(d.filter)[0]) === JSON.stringify({ $in: ['/platform/agent/Avatar/p1'] }))).toBe(true);
    expect(removed).toEqual([{ collection: Collections.Users, id: 'u1' }]);
    // Every link the account held goes with it (D31).
    expect(deleted.filter((d) => d.collection === Collections.AccountLinks)).toEqual([
      { collection: Collections.AccountLinks, filter: { userId: 'u1' } },
    ]);
  });

  it('⛔ never touches founder, a non-test email, or a handle that is not wire-', async () => {
    await TestHarnessApi.purgeTestLitter();
    const ids = [...removed.map((r) => r.id), ...deleted.map((d) => String(d.filter.userId ?? ''))];
    expect(ids).not.toContain('u2');
    expect(ids).not.toContain('u3');
    expect(ids).not.toContain('u4');
  });

  it('leaves a connected test character, and says so', async () => {
    vi.mocked(PlayerApi.connectedAvatars).mockReturnValue([
      { getIdentityPath: () => '/platform/agent/Avatar/p1' } as never,
    ]);
    const r = await TestHarnessApi.purgeTestLitter();
    expect(r.characters).toBe(0);
    expect(r.skipped).toEqual(['wire-walker-a1-b2 (connected)']);
    expect(removed).toEqual([]);
    expect(retired).toEqual([]);
  });

  it('never deletes from an append-only ledger', async () => {
    await TestHarnessApi.purgeTestLitter();
    const ledgers = [Collections.BankLedger, Collections.RenownEvents, Collections.StandingLedger];
    expect(deleted.some((d) => (ledgers as string[]).includes(d.collection))).toBe(false);
  });
});
