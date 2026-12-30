/**
 * `TestHarnessApi.purgeTestLitter` — the wire purge (test-world-lifecycle
 * D4). Test litter is a `wire-` handle AND an `@e2e.local` email, never a
 * named survivor; a connected character is left and said; each owner
 * is closed by `PlayerApi.closeAccounts` (front-page D15: offices, group
 * seats, business seats, balances retired to the reserve, titles — a
 * scaffold title back to its claim), then the per-player rows, the account
 * and every link it held go. Every store and owner is stubbed: this proves the selection
 * and the order; the drive proves it against a world.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { TestHarnessApi } from '../../../../api/test-harness';
import { PersistApi } from '../../../../api/persist';
import { PlayerApi } from '../../../../api/player';
import { CompactApi } from '../../../../api/compact';
import { ConnectionApi } from '../../../../api/connection';
import { GroupApi } from '../../../../api/group';
import { ParcelApi } from '../../../../api/parcel';
import { BankingApi } from '../../../../api/banking';
import { Money } from '../../../../lib/banking/Money';
import { Collections } from '../../../../lib/persistence/Collections';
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
  vi.spyOn(CompactApi, 'vacateSeatsOf').mockImplementation(async (pids) => (pids.includes('p1') ? 1 : 0));
  vi.spyOn(ConnectionApi, 'getAllInteractives').mockReturnValue([]);
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockResolvedValue(null);
  vi.spyOn(GroupApi, 'groupsOf').mockImplementation(async (keys) =>
    keys.includes('/platform/agent/Avatar/p1')
      ? [{ path: '/test/groups/testbed', name: 'testbed', members: ['/platform/agent/Avatar/p1'] }]
      : []);
  vi.spyOn(GroupApi, 'dropMember').mockResolvedValue(true);
  vi.spyOn(ParcelApi, 'extentsOwnedBy').mockImplementation(async (owner) =>
    owner.kind === 'player' && owner.templatePath === '/platform/agent/Avatar/p1' ? ['/world/testbed/annex'] : []);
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
    expect(CompactApi.vacateSeatsOf).toHaveBeenCalledWith(['p1']);
    expect(r.seats).toBe(1);
    expect(r.titles).toBe(1);
    expect(ParcelApi.transfer).toHaveBeenCalledWith('/world/testbed/annex', { kind: 'group', path: expect.stringMatching(/\/groups\/testbed-annex$/) });
    expect(retired).toEqual([{ account: 'acct-p1', minor: 250, reason: 'wire purge' }]);
    expect(r.sunkMinor).toBe(250);
    expect(deleted.map((d) => d.collection)).toEqual(
      expect.arrayContaining([Collections.HolderSnapshots, Collections.PlayerFrames, Collections.Beliefs]),
    );
    // The account's own rows go by the account; every other by the character.
    const byAccount: string[] = [Collections.AccountLinks, Collections.AccountAddresses];
    const perPlayer = deleted.filter((d) => !byAccount.includes(d.collection));
    expect(perPlayer.every((d) => JSON.stringify(Object.values(d.filter)[0]) === JSON.stringify({ $in: ['/platform/agent/Avatar/p1'] }))).toBe(true);
    expect(removed).toEqual([{ collection: Collections.Users, id: 'u1' }]);
    // Every link the account held goes with it (D31).
    expect(deleted.filter((d) => d.collection === Collections.AccountLinks)).toEqual([
      { collection: Collections.AccountLinks, filter: { userId: 'u1' } },
    ]);
    // Where it signed up and in from goes; a ban's own rows are not named.
    const addresses = deleted.filter((d) => d.collection === Collections.AccountAddresses);
    expect(addresses).toHaveLength(1);
    expect(addresses[0]!.filter.userId).toBe('u1');
    expect(JSON.stringify(addresses[0]!.filter.kind)).not.toContain('ban');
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
