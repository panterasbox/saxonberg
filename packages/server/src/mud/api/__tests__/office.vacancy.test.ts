/**
 * The vacancy rule (archive D3) as the seat-gated acts read it: a vacant
 * executive seat's duties are the Prime Minister's and nobody else's; a
 * vacant elected seat's are nobody's; a filled seat's are its holder's
 * alone. Read through the shipped readers — the Governor's and the
 * Minister of Finance's validators, an `office` appointing authority (the
 * High Constable's, which seats the Constabulary) — over a real
 * `OfficeRegistry` and an in-memory store.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import OfficeRegistry from '../../platform/idea/registry/OfficeRegistry';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { CompactApi } from '../compact';
import { EmploymentApi } from '../employment';
import { StuffApi } from '../stuff';
import { Document } from '../../lib/persistence/Document';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import requiresGovernor from '../../lib/command/validators/requiresGovernor';
import requiresFinanceMinister from '../../lib/command/validators/requiresFinanceMinister';
import type { CommandContext } from '../command';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

let store: Map<string, Doc[]>;
let ids = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) store.set(name, (arr = []));
  return arr;
}

function seed(name: string, doc: Doc): void {
  col(name).push({ ...doc, _id: doc._id ?? `s${++ids}` });
}

function installStore(): void {
  store = new Map();
  ids = 0;
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save: vi.fn(async (name: string, doc: Doc) => {
      const arr = col(name);
      const id = doc._id ?? `s${++ids}`;
      const at = arr.findIndex((d) => d._id === id);
      if (at >= 0) arr[at] = { ...doc, _id: id };
      else arr.push({ ...doc, _id: id });
      return id;
    }),
    findById: vi.fn(async (name: string, id: string) => col(name).find((d) => d._id === id) ?? null),
    delete: vi.fn(async (name: string, id: string) => {
      const arr = col(name);
      const at = arr.findIndex((d) => d._id === id);
      if (at >= 0) arr.splice(at, 1);
    }),
    find: vi.fn(async (name: string, q: Record<string, unknown>) => {
      const arr = col(name);
      if (typeof q.playerIds === 'string') {
        return arr.filter((d) => Array.isArray(d.playerIds) && (d.playerIds as string[]).includes(q.playerIds as string));
      }
      const keys = Object.keys(q);
      return arr.filter((d) => keys.every((k) => d[k] === q[k]));
    }),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

function avatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

/** Ask a seat validator's preload, then its body, as the dispatcher does. */
async function passes(validator: typeof requiresGovernor, giver: Avatar): Promise<boolean> {
  const ctx = { commandGiver: giver, verb: 'reserve' } as unknown as CommandContext;
  const allowed = await validator.preload!(ctx);
  return validator(ctx, allowed) === undefined;
}

const ENV = 'FOUNDER_TWITCH_HANDLE';

describe('the vacancy rule (archive D3)', () => {
  let prev: string | undefined;

  beforeEach(async () => {
    prev = process.env[ENV];
    process.env[ENV] = 'pm_handle';
    installStore();
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
    seed('users', { _id: 'u-pm', playerIds: ['pm'] });
    seed('account_links', { userId: 'u-pm', provider: 'twitch', externalId: 't1', handle: 'pm_handle', purposes: ['login', 'broadcast'] });
    seed('users', { playerIds: ['wren'] });
    seed('users', { playerIds: ['bea'] });
    const reg = makeStuffAtPath(() => new OfficeRegistry(), '/platform/idea/registry/OfficeRegistry');
    await reg.onCreate();
  });

  afterEach(() => {
    if (prev === undefined) delete process.env[ENV];
    else process.env[ENV] = prev;
    vi.restoreAllMocks();
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
  });

  it("a vacant Governor's `reserve` passes for the Prime Minister and for nobody else", async () => {
    expect(await passes(requiresGovernor, avatar('pm'))).toBe(true);
    expect(await passes(requiresGovernor, avatar('bea'))).toBe(false);
  });

  it("a vacant Minister of Finance's `treasury` passes for the Prime Minister and nobody else", async () => {
    expect(await passes(requiresFinanceMinister, avatar('pm'))).toBe(true);
    expect(await passes(requiresFinanceMinister, avatar('bea'))).toBe(false);
  });

  it("a filled seat is its holder's alone: the Prime Minister no longer passes", async () => {
    await CompactApi.assignOfficeForTest('wren', 'central-bank-governor');
    expect(await passes(requiresGovernor, avatar('wren'))).toBe(true);
    expect(await passes(requiresGovernor, avatar('pm'))).toBe(false);
    // Emptied again, the duties return to the Prime Minister.
    await CompactApi.vacateOfficeForTest('central-bank-governor');
    expect(await passes(requiresGovernor, avatar('pm'))).toBe(true);
  });

  it("a vacant High Constable's appointing authority passes for the Prime Minister", async () => {
    const hc = { kind: 'office', office: 'high-constable' } as const;
    expect(await EmploymentApi.holdsAuthority(avatar('pm'), hc)).toBe(true);
    expect(await EmploymentApi.holdsAuthority(avatar('bea'), hc)).toBe(false);
  });

  it("a vacant Speaker's seat passes for nobody, the Prime Minister included", async () => {
    for (const key of ['speaker-capital-house', 'speaker-labor-house', 'speaker-consumer-house']) {
      expect(await CompactApi.holdsOffice(avatar('pm'), key), key).toBe(false);
      expect(await CompactApi.holdsOffice(avatar('bea'), key), key).toBe(false);
      const speaker = { kind: 'office', office: key } as const;
      expect(await EmploymentApi.holdsAuthority(avatar('pm'), speaker), key).toBe(false);
    }
  });

  it('seatWords says who holds a seat, or what its vacancy means', async () => {
    expect(await CompactApi.seatWords('archivist')).toBe('the Archivist (vacant — duties with the Prime Minister)');
    expect(await CompactApi.seatWords('speaker-capital-house')).toBe('the Speaker of the Capital House (vacant)');
    expect(await CompactApi.seatWords('grand-vizier')).toBe('grand-vizier');
    await CompactApi.assignOfficeForTest('wren', 'archivist');
    expect(await CompactApi.seatWords('archivist')).toMatch(/^the Archivist \(.+\)$/);
    expect(await CompactApi.seatWords('archivist')).not.toContain('vacant');
  });
});
