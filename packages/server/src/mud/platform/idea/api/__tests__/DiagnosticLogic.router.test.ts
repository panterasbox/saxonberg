/**
 * The diagnostic push router (content-packs wave 3, D7): a `pack.<id>`
 * channel's diagnostic goes to the pack's maintainers when it is staffed
 * (the group's online members), to the executive's people when it is not;
 * every other channel still goes to the row's author.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { PersistApi } from '../../../../api/persist';
import { ProvenanceApi } from '../../../../api/provenance';
import { PackApi } from '../../../../api/pack';
import { GroupApi } from '../../../../api/group';
import { CompactApi } from '../../../../api/compact';
import { MudlogApi } from '../../../../api/mudlog';
import { StuffApi } from '../../../../api/stuff';
import { ParcelApi } from '../../../../api/parcel';
import { AccessApi } from '../../../../api/access';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { ModuleApi } from '../../../../api/module';
import { TestHarnessApi } from '../../../../api/test-harness';
import Avatar from '../../../agent/PrimaryAvatar';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../lib/stuff/Stuff';

let pushed: string[];

function makeAvatar(id: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  return av;
}

/** One diagnostic, recorded; the push it makes resolves on its own. */
async function fire(d: { path?: string | null; channel?: string; message?: string }): Promise<void> {
  await DiagnosticApi.record({ path: d.path ?? null, message: d.message ?? 'm', ...(d.channel ? { channel: d.channel } : {}) });
  await new Promise((r) => setTimeout(r, 5));
}

beforeEach(() => {
  StuffApi.clearAll();
  pushed = [];
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistApi, 'save').mockResolvedValue(undefined as never);
  vi.spyOn(MudlogApi, 'error').mockImplementation(((_c: string, _m: unknown, opts: { to: Stuff }) => {
    pushed.push(opts.to.getTemplatePath() ?? '?');
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the diagnostic router', () => {
  it('a staffed pack channel → the maintainers group\'s online members', async () => {
    const a = makeAvatar('a');
    const b = makeAvatar('b');
    vi.spyOn(PackApi, 'maintainersOf').mockResolvedValue({ maintainers: { group: '/test/groups/g1' }, staffed: true, fallback: { organization: '/compact/executive/organization/prime-minister' } });
    const members = vi.spyOn(GroupApi, 'membersOf').mockResolvedValue([a, b]);
    await fire({ channel: 'pack.lounge' });
    expect(members).toHaveBeenCalledWith('/test/groups/g1');
    expect(pushed.sort()).toEqual(['/platform/agent/Avatar/a', '/platform/agent/Avatar/b']);
  });

  it('an unstaffed pack channel → the executive\'s people', async () => {
    const pm = makeAvatar('pm');
    vi.spyOn(PackApi, 'maintainersOf').mockResolvedValue({ maintainers: { group: 'world-seed-maintainers' }, staffed: false, fallback: { organization: '/compact/executive/organization/prime-minister' } });
    const committee = vi.spyOn(CompactApi, 'committeeMembersOf').mockResolvedValue([pm]);
    await fire({ channel: 'pack.world-seed' });
    expect(committee).toHaveBeenCalledWith('/compact/executive/organization/prime-minister');
    expect(pushed).toEqual(['/platform/agent/Avatar/pm']);
  });

  it('an author channel → the author, as before', async () => {
    const alice = makeAvatar('alice');
    vi.spyOn(ProvenanceApi, 'authorOf').mockResolvedValue(alice.getTemplatePath());
    await fire({ channel: 'zone.lounge', path: '/test/lounge/x' });
    expect(pushed).toEqual(['/platform/agent/Avatar/alice']);
  });
});

describe('⭐ the push reaches whoever it names (the inbox build, D17: the router is one of two that may)', () => {
  it('a title holder with no command running has the line, and it is in their log', async () => {
    vi.mocked(MudlogApi.error).mockRestore();
    const keeper = makeAvatar('keeper');
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'player', templatePath: '/platform/agent/Avatar/keeper' } as never);
    await fire({ channel: 'content-error', path: '/home/keeper/recipes/x', message: 'not a band' });
    expect(keeper.sessionLog().map((l) => `${l.level} ${l.category}: ${l.said}`)).toEqual(['error diagnostic.content-error: ⚠ content-error: not a band']);
  });
});

describe('⭐ shownToReader — the listing\'s own rule, of one that just happened (the inbox build, D18)', () => {
  it('is yours under an extent you hold, a pack\'s when you maintain it, and nobody else\'s', async () => {
    const reader = makeAvatar('reader');
    class Dispatcher {}
    ModuleApi._stampForTest(Dispatcher, '/platform/idea/api/CommandLogic#CommandLogic');
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/test/mine']);
    vi.spyOn(PackApi, 'maintainersOf').mockResolvedValue(null as never);
    const ask = (row: { path: string | null; channel?: string }) => TestHarnessApi.actAs(reader, () =>
      ExecutionContextApi.run(null, new Dispatcher(), 'reportFailure', undefined, async () => DiagnosticApi.shownToReader(row)),
    );
    expect(await ask({ path: '/test/mine/recipes/x', channel: 'content-error' })).toBe(true);
    expect(await ask({ path: '/test/mineral/x' })).toBe(false);
    expect(await ask({ path: '/platform/idea/cmd/shell/CatController' })).toBe(false);
    expect(await ask({ path: null })).toBe(false);
    // Nobody but the dispatcher asks it of anybody.
    await expect(TestHarnessApi.actAs(reader, async () => DiagnosticApi.shownToReader({ path: null }))).rejects.toThrow(/denied/i);
  });
});
