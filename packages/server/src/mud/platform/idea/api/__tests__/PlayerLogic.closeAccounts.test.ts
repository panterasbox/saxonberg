/**
 * `PlayerApi.closeAccounts` — closing an account (front-page D15): the
 * test purge's sequence, moved. Its characters' seats, titles, bodies and
 * balances go, then the per-player rows, the account and its links; a
 * connected session is closed first, never skipped; no append-only ledger
 * is deleted from, and the reserve's memo says the fact, never why. Every
 * store is stubbed: this proves the phases; the boot proves them on a world.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { PlayerApi } from '../../../../api/player';
import { PersistApi } from '../../../../api/persist';
import { CompactApi } from '../../../../api/compact';
import { FloorApi } from '../../../../api/floor';
import { ConnectionApi } from '../../../../api/connection';
import { GroupApi } from '../../../../api/group';
import { ZoneApi } from '../../../../api/zone';
import { ContractApi } from '../../../../api/contract';
import { ParcelApi } from '../../../../api/parcel';
import { BankingApi } from '../../../../api/banking';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { Money } from '../../../../lib/banking/Money';
import { Collections } from '../../../../lib/persistence/Collections';
import { User } from '../../../../lib/identity/User';

const user = (id: string, playerIds: string[]) => Object.assign(new User(), { _id: id, playerIds });

let deleted: Array<{ collection: string; filter: Record<string, unknown> }>;
let removed: Array<{ collection: string; id: string }>;
let retired: Array<{ account: string; minor: number; reason: string }>;
let ended: { userId: string; notice: unknown }[];

/** The network boundary: a root planted by a class the mud loader never stamped. */
function atTheDoor<T>(fn: () => Promise<T>): Promise<T> {
  class Backend {}
  return ExecutionContextApi.runRoot(Backend, 'test', fn, { acting: { system: 'auth' } });
}

beforeEach(() => {
  deleted = [];
  removed = [];
  retired = [];
  ended = [];
  vi.spyOn(User, 'findById').mockImplementation((async (id: string) => (id === 'u1' ? user('u1', ['p1', 'p2']) : null)) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(PlayerApi, 'loadAvatarForUser').mockResolvedValue(null);
  vi.spyOn(CompactApi, 'vacateSeatsOf').mockResolvedValue(1);
  vi.spyOn(FloorApi, 'vacateSeatsOf').mockResolvedValue(1);
  vi.spyOn(ConnectionApi, 'endSessions').mockImplementation(async (userId, notice) => {
    ended.push({ userId, notice });
    return 1;
  });
  vi.spyOn(GroupApi, 'groupsOf').mockResolvedValue([
    { path: '/guild/x', name: 'x', members: ['/platform/agent/Avatar/p1', '/platform/agent/Avatar/other'] },
  ] as never);
  vi.spyOn(GroupApi, 'dropMember').mockResolvedValue(true);
  vi.spyOn(ParcelApi, 'extentsOwnedBy').mockImplementation(async (owner) =>
    owner.kind === 'player' && owner.templatePath === '/platform/agent/Avatar/p2' ? ['/test/x/plot'] : []);
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockResolvedValue(null);
  vi.spyOn(ParcelApi, 'transfer').mockResolvedValue({} as never);
  vi.spyOn(BankingApi, 'accountIdsOf').mockImplementation(async (owner) =>
    owner === '/platform/agent/Avatar/p1' ? ['acct-p1'] : []);
  vi.spyOn(BankingApi, 'balanceOf').mockImplementation((id) =>
    Money.of(id === 'acct-p1' ? 400 : 0, BankingApi.compactCurrency()));
  vi.spyOn(BankingApi, 'retire').mockImplementation(async (account, amount, reason) => {
    retired.push({ account, minor: amount.minor, reason });
  });
  vi.spyOn(ParcelApi, 'heldUnitsOf').mockImplementation(async (who) =>
    (who === '/platform/agent/Avatar/p2' ? [{ getExtent: () => '/test/dorm/room' }] : []) as never);
  vi.spyOn(ParcelApi, 'revokeUse').mockResolvedValue(true as never);
  vi.spyOn(ZoneApi, 'resolveEnclosingZoneForPath').mockResolvedValue(null as never);
  vi.spyOn(ContractApi, 'closePostingsOf').mockResolvedValue(1);
  vi.spyOn(PersistApi, 'whenQuiet').mockResolvedValue(true);
  vi.spyOn(PersistApi, 'deleteMany').mockImplementation(async (collection, filter) => {
    deleted.push({ collection, filter });
    return 1;
  });
  vi.spyOn(PersistApi, 'delete').mockImplementation(async (collection, id) => {
    removed.push({ collection, id });
  });
});
afterEach(() => vi.restoreAllMocks());

describe('PlayerApi.closeAccounts (front-page D15)', () => {
  it('⭐ leaves no account, link or per-player row; seats, titles and money go first', async () => {
    const r = await atTheDoor(() => PlayerApi.closeAccounts(['u1'], 'account closed'));
    expect(r).toMatchObject({ accounts: 1, characters: 2, offices: 2, seats: 1, titles: 1, balances: 1, sunkMinor: 400 });
    expect(CompactApi.vacateSeatsOf).toHaveBeenCalledWith(['p1', 'p2']);
    // The seats a house elected them to are the floor's to empty, by identity.
    expect(FloorApi.vacateSeatsOf).toHaveBeenCalledWith(['/platform/agent/Avatar/p1', '/platform/agent/Avatar/p2']);
    expect(GroupApi.dropMember).toHaveBeenCalledWith('/guild/x', '/platform/agent/Avatar/p1');
    expect(GroupApi.dropMember).not.toHaveBeenCalledWith('/guild/x', '/platform/agent/Avatar/other');
    // Up the tree: nothing above it, so the treasury.
    expect(ParcelApi.transfer).toHaveBeenCalledWith('/test/x/plot', { kind: 'organization', templatePath: '/compact/executive/organization/treasury' });
    expect(removed).toEqual([{ collection: Collections.Users, id: 'u1' }]);
    expect(deleted).toContainEqual({ collection: Collections.AccountLinks, filter: { userId: 'u1' } });
    for (const c of [Collections.HolderSnapshots, Collections.PlayerFrames, Collections.Transcripts, Collections.Beliefs, Collections.DispositionEvents]) {
      expect(JSON.stringify(deleted.find((d) => d.collection === c)?.filter)).toContain('/platform/agent/Avatar/p1');
    }
  });

  it('⭐ keeps no address it signed in from; a ban\'s own rows stay (finalize audit 3)', async () => {
    await atTheDoor(() => PlayerApi.closeAccounts(['u1'], 'account closed'));
    expect(deleted).toContainEqual({ collection: Collections.AccountAddresses, filter: { userId: 'u1', kind: { $in: ['signup', 'signin'] } } });
  });

  it('⭐ what it let goes back, and what it posted closes before its balance is retired (finalize audit 9)', async () => {
    await atTheDoor(() => PlayerApi.closeAccounts(['u1'], 'account closed'));
    expect(ParcelApi.revokeUse).toHaveBeenCalledWith('/test/dorm/room', '/platform/agent/Avatar/p2');
    expect(ContractApi.closePostingsOf).toHaveBeenCalledWith('/platform/agent/Avatar/p1', 'account closed');
    expect(vi.mocked(ContractApi.closePostingsOf).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(BankingApi.retire).mock.invocationCallOrder[0]!,
    );
  });

  it('⭐ touches no ledger line: nothing deleted from an append-only ledger; the reserve memo is the fact, never why', async () => {
    await atTheDoor(() => PlayerApi.closeAccounts(['u1'], 'account closed'));
    const ledgers: string[] = [Collections.BankLedger, Collections.RenownEvents, Collections.StandingLedger];
    expect(deleted.some((d) => ledgers.includes(d.collection))).toBe(false);
    expect(retired).toEqual([{ account: 'acct-p1', minor: 400, reason: 'account closed' }]);
  });

  it('a connected session is closed first, never skipped — and only that account\'s', async () => {
    await atTheDoor(() => PlayerApi.closeAccounts(['u1'], 'account closed'));
    expect(ended).toEqual([{ userId: 'u1', notice: null }]);
  });

  it('a guest principal or nothing at all closes nothing', async () => {
    const r = await atTheDoor(() => PlayerApi.closeAccounts(['anon:abc', ''], 'account closed'));
    expect(r.accounts).toBe(0);
    expect(removed).toEqual([]);
    expect(deleted).toEqual([]);
  });

  it('⛔ refused to a caller that is neither the door nor the purge', async () => {
    await expect(
      ExecutionContextApi.runRoot(null, 'elsewhere', async () => PlayerApi.closeAccounts(['u1'], 'x'), { acting: { system: 'test' } }),
    ).rejects.toThrow(/denied PlayerApi.closeAccounts/);
    expect(removed).toEqual([]);
  });
});
