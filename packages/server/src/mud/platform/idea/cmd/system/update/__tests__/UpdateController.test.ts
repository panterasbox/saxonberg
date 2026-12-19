/**
 * UpdateController — the Prime Minister's `update` reads the
 * three summary lines first (live since the last reboot · new things only
 * · waiting for a reboot), each only when it names a merge, and the
 * per-merge lines follow. Anyone else gets no follow lines at all (the
 * status carries `follow: null` for them — decided in AppLogic).
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import UpdateController from '../UpdateController';
import { AppApi, type FollowStatus, type UpdateStatus } from '../../../../../../api/app';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { StuffApi } from '../../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { BuildVersion } from '../../../../../../lib/update/BuildVersion';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { RebootModel } from '../../reboot/RebootControllerBase';

const merge = (iid: number, title: string) => ({ sha: `${iid}`.padEnd(40, 'a'), iid, title });

const follow = (over: Partial<FollowStatus> = {}): FollowStatus => ({
  ref: 'origin/master',
  refusal: null,
  appliedAtReboot: [],
  live: [],
  failed: null,
  held: null,
  client: null,
  needsReboot: null,
  behind: null,
  content: [],
  keeping: [],
  ...over,
});

describe('UpdateController — the summary lines', () => {
  let lines: { code: string; facts: Record<string, unknown> }[];

  const run = async (f: FollowStatus | null): Promise<void> => {
    const status: UpdateStatus = { version: BuildVersion.NONE, liveSince: '', reboot: null, follow: f };
    vi.spyOn(AppApi, 'updateStatus').mockResolvedValue(status);
    const ctrl = makeStuff(() => new UpdateController());
    const ctx = { commandGiver: {} } as unknown as CommandContext;
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({} as RebootModel, ctx));
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    lines = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => {
      lines.push({ code, facts });
      return null;
    }) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('reads the three lists first, then the per-merge lines', async () => {
    await run(
      follow({
        live: [
          { ...merge(868, 'audience writes'), need: 'live', reloaded: 3 },
          { ...merge(889, 'lamps'), need: 'new things only', reloaded: 14 },
          { ...merge(874, 'restrooms'), need: 'content', reloaded: 0 },
        ],
        needsReboot: { ...merge(905, 'build config'), cause: 'table', tableKind: 'build', why: '', reaches: 0 },
      }),
    );
    expect(lines.map((l) => l.code)).toEqual([
      'update-live-since',
      'update-new-things',
      'update-waiting',
      'update-live',
      'update-live',
      'update-live',
      'update-needs-build',
      'reboot-none',
    ]);
    expect(lines[0]!.facts.merges).toBe('!868 audience writes, !874 restrooms');
    expect(lines[1]!.facts.merges).toBe('!889 lamps');
    expect(lines[2]!.facts.merges).toBe('!905 build config');
    expect(lines[6]!.facts.merge).toBe('!905 build config');
  });

  it('prints a summary line only when it names a merge', async () => {
    await run(follow({ live: [{ ...merge(889, 'lamps'), need: 'new things only', reloaded: 14 }] }));
    expect(lines.map((l) => l.code)).toEqual(['update-new-things', 'update-live', 'reboot-none']);
  });

  it('a merge whose client bundle never came reads the failed-build line', async () => {
    await run(follow({ client: merge(889, 'lamps'), behind: { blocker: merge(889, 'lamps'), merges: [merge(890, 'trade glass')] } }));
    expect(lines.map((l) => l.code)).toEqual(['update-behind', 'update-client', 'reboot-none']);
    expect(lines[1]!.facts).toEqual({ merge: '!889' });
  });

  it('anyone else reads no follow lines at all', async () => {
    await run(null);
    expect(lines.map((l) => l.code)).toEqual(['reboot-none']);
  });
});
