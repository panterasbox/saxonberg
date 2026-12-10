/**
 * The jury pool is account tenure (archive D14; the Court Act, Schedule
 * S.1): `CompactApi.inJuryPool` admits a member whose account is at least
 * `court.juryTenure` days old — and, with the setting unset, only an
 * account as old as the oldest. A guest and an NPC have no account and
 * never sit.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { CompactApi } from '../compact';
import { AppApi } from '../app';
import { StuffApi } from '../stuff';
import { User } from '../../lib/identity/User';
import { Idea } from '../../lib/stuff/Idea';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 6, 12);

interface Row extends Record<string, unknown> {
  _id: string;
  createdAt: Date;
}

let users: Row[];
let tenure = '';

function account(id: string, daysOld: number): User {
  const row: Row = { _id: id, createdAt: new Date(NOW - daysOld * DAY), playerIds: [`p-${id}`] };
  users.push(row);
  return Object.assign(new User(), { _id: row._id, createdAt: row.createdAt, playerIds: row.playerIds });
}

function body(user: User): Avatar {
  const id = user.playerIds[0]!;
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  av.setUser(user);
  return av;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  users = [];
  tenure = '';
  StuffApi.clearAll();
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === AppSettingKeys.courtJuryTenure ? tenure : '') as never);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    find: vi.fn(async (name: string, _q: Record<string, unknown>, opts?: { sort?: Record<string, 1 | -1>; limit?: number }) => {
      if (name !== 'users') return [];
      const rows = [...users];
      if (opts?.sort?.createdAt === 1) rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      return opts?.limit ? rows.slice(0, opts.limit) : rows;
    }),
    findById: vi.fn(async () => null),
    save: vi.fn(async () => 'x'),
    delete: vi.fn(async () => undefined),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the jury pool by account tenure (archive D14)', () => {
  it('unset: only the oldest account sits', async () => {
    const pm = body(account('pm', 400));
    const bea = body(account('bea', 30));
    expect(await CompactApi.inJuryPool(pm)).toBe(true);
    expect(await CompactApi.inJuryPool(bea)).toBe(false);
  });

  it('unset: two accounts equally oldest both sit', async () => {
    const a = body(account('a', 400));
    const b = body(account('b', 400));
    body(account('c', 10));
    expect(await CompactApi.inJuryPool(a)).toBe(true);
    expect(await CompactApi.inJuryPool(b)).toBe(true);
  });

  it('set to 30: every account at least 30 days old, by real time', async () => {
    tenure = '30';
    const old = body(account('old', 31));
    const exactly = body(account('exactly', 30));
    const young = body(account('young', 29));
    expect(await CompactApi.inJuryPool(old)).toBe(true);
    expect(await CompactApi.inJuryPool(exactly)).toBe(true);
    expect(await CompactApi.inJuryPool(young)).toBe(false);
  });

  it('set to 0: every account sits', async () => {
    tenure = '0';
    body(account('pm', 400));
    const fresh = body(account('fresh', 0));
    expect(await CompactApi.inJuryPool(fresh)).toBe(true);
  });

  it('a guest and an NPC never sit, whatever the tenure', async () => {
    tenure = '0';
    const guestUser = new User();
    guestUser.anonymous = true;
    const guest = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/guest');
    guest.setPlayerId('guest');
    guest.setUser(guestUser);
    expect(await CompactApi.inJuryPool(guest)).toBe(false);
    expect(await CompactApi.inJuryPool(makeStuff(() => new Idea()))).toBe(false);
    expect(await CompactApi.inJuryPool(null)).toBe(false);
  });
});
