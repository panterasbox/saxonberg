/**
 * The `pack` controllers (one per subcommand, over PackControllerBase) —
 * thin wrappers over PackApi: routing per subcommand, the two
 * controller-enforced rules (`install` without `--dry-run` is rejected;
 * `--keep` without `--pin` does not exist), the three-body diff rendering.
 * An unknown subcommand is the framework's (`unknown-subcommand`, before
 * any controller is cloned). PackApi is stubbed; authorization is declarative
 * (`requiresPackInstaller` in pack.yaml) and tested with the validator.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PackStatusController from '../PackStatusController';
import PackInstallController from '../PackInstallController';
import PackSyncController from '../PackSyncController';
import PackStaffController from '../PackStaffController';
import PackProvisionController from '../PackProvisionController';
import PackDiffController from '../PackDiffController';
import PackResolveController from '../PackResolveController';
import PackPinController from '../PackPinController';
import PackUnpinController from '../PackUnpinController';
import type { PackControllerBase } from '../PackControllerBase';
import { PackApi } from '../../../../../../api/pack';
import Avatar from '../../../../../agent/PrimaryAvatar';
import type Interactive from '../../../../Interactive';
import { MessageApi } from '../../../../../../api/message';
import { Idea } from '../../../../../../lib/stuff/Idea';
import { makeStuff, makeStuffAtPath } from '../../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import type { PackReconcileResult } from '../../../../../../api/pack';
import { TestHarnessApi } from '../../../../../../api/test-harness';

/** The controller `pack.yaml` names for a subcommand. */
const CONTROLLERS: Record<string, () => PackControllerBase> = {
  status: () => new PackStatusController(),
  install: () => new PackInstallController(),
  sync: () => new PackSyncController(),
  staff: () => new PackStaffController(),
  provision: () => new PackProvisionController(),
  diff: () => new PackDiffController(),
  resolve: () => new PackResolveController(),
  pin: () => new PackPinController(),
  unpin: () => new PackUnpinController(),
};

function controllerFor(model: { subcommand?: string }): PackControllerBase {
  const make = CONTROLLERS[model.subcommand ?? ''];
  if (!make) throw new Error(`no pack controller for '${model.subcommand}'`);
  return makeStuff(make);
}

interface PackArgs extends CommandModel {
  subcommand?: string;
  packId?: string;
  path?: string;
  dryRun?: boolean;
  takePack?: boolean;
  keep?: boolean;
  pin?: boolean;
  export?: boolean;
}

const OK: PackReconcileResult = {
  packId: 'base-library',
  inserted: [],
  updated: ['/stuff/idea/material/spirit/gin'],
  deleted: [],
  kept: [],
  merged: [],
  archived: [],
  conflicts: [],
  pinnedSkipped: 0,
  normalized: 0,
  quantityTables: 0,
  documents: {},
  reapplied: 1,
  failure: null,
  requires: {
    groupsCreated: [], groupsFound: [], titlesGranted: [], titlesKept: [],
    titlesRegranted: [], titleConflicts: [], membersAdded: [], skippedSold: [],
  },
  boot: { 'sync-read': 0, producer: 0 },
  staffed: false,
      rung: 'data',
      classOrigins: {},
      codeReloaded: [],
};

let note: ReturnType<typeof vi.fn>;
let told: string[];
let promptTextFn: ReturnType<typeof vi.fn>;

function ctxFor(actor: Idea, interactive?: Interactive): CommandContext {
  note = vi.fn();
  return { commandGiver: actor as never, note, interactive } as unknown as CommandContext;
}

/** A giver with an Interactive attached (the prompt needs one). */
async function runAs(model: PackArgs): Promise<void> {
  const actor = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/dev');
  actor.setPlayerId('dev');
  const interactive = {
    id: 'i',
    promptText: promptTextFn,
  } as unknown as Interactive;
  actor.addInteractive(interactive);
  const ctrl = controllerFor(model);
  // ⭐ The COMMAND's Interactive is what a prompt asks (D23).
  await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model, ctx$)))(ctxFor(actor as unknown as Idea, interactive));
}

async function run(model: PackArgs): Promise<void> {
  const actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/dev');
  const ctrl = controllerFor(model);
  await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute(model, ctx$)))(ctxFor(actor));
}

beforeEach(() => {
  vi.restoreAllMocks();
  told = [];
  promptTextFn = vi.fn().mockResolvedValue('');
  vi.spyOn(PackApi, 'orphans').mockResolvedValue([]);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (m: unknown) => {
      told.push(String((m as { toString(): string }).toString()));
      return b;
    };
    b.send = () => {};
    return b as never;
  });
});

afterEach(() => vi.restoreAllMocks());

const rejected = (reason: string) =>
  expect(note).toHaveBeenCalledWith(expect.objectContaining({ kind: 'controller-rejected', reason }));

describe('pack — one controller per subcommand', () => {
  it('status lists the template rows under no pack (listed, never deleted)', async () => {
    vi.spyOn(PackApi, 'status').mockResolvedValue([
      { packId: 'p', discovered: true, refused: null, manifestVersion: '0.1.0', rung: 'data', code: null, dependsOn: [], record: null, maintainers: null, titleConflicts: [] },
    ]);
    vi.spyOn(PackApi, 'orphans').mockResolvedValue(['/obj/OldThing', '/obj/Older']);
    await run({ subcommand: 'status' });
    expect(told.join('\n')).toContain('2 template row(s) under no pack: /obj/OldThing, /obj/Older');
  });

  it('⭐ sync of an UNSTAFFED pack names `pack staff` and asks nothing; a staffed pack says nothing', async () => {
    vi.spyOn(PackApi, 'orphans').mockResolvedValue([]);
    const sync = vi.spyOn(PackApi, 'sync').mockResolvedValue({ ...OK, staffed: false });
    const staff = vi.spyOn(PackApi, 'staff').mockResolvedValue(true);
    await runAs({ subcommand: 'sync', packId: 'world-seed' });
    expect(sync).toHaveBeenCalledWith('world-seed');
    // ⚠ No prompt any more — its typed answer went in as a raw member
    // path and never matched anybody (controller-liquidity W7b).
    expect(promptTextFn).not.toHaveBeenCalled();
    expect(staff).not.toHaveBeenCalled();
    expect(told.join('\n')).toContain('pack staff world-seed');

    told.length = 0;
    sync.mockResolvedValue({ ...OK, staffed: true });
    await runAs({ subcommand: 'sync', packId: 'world-seed' });
    expect(told.join('\n')).not.toContain('pack staff');
  });

  it('⭐ staff <packId> [<person>] adds the person — keyed on IDENTITY — or you', async () => {
    const staff = vi.spyOn(PackApi, 'staff').mockResolvedValue(true);
    await runAs({ subcommand: 'staff', packId: 'world-seed' });
    expect(staff).toHaveBeenCalledWith('world-seed', '/platform/agent/Avatar/dev');
    expect(told.join('\n')).toContain("You now maintain pack 'world-seed'");

    const deputy = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/deputy');
    deputy.setPlayerId('deputy');
    await runAs({
      subcommand: 'staff',
      packId: 'world-seed',
      person: { stuff: deputy },
    } as PackArgs);
    expect(staff).toHaveBeenLastCalledWith('world-seed', deputy.getIdentityPath());
  });

  it('provision <packId> → PackApi.provision; prints maintainers, groups and titles', async () => {
    const provision = vi.spyOn(PackApi, 'provision').mockResolvedValue({
      packId: 'world-seed',
      maintainers: { group: '/world-seed/groups/maintainers', staffed: false, members: [] },
      groups: [{ path: '/studio/eternal/duncan-hall/groups/staff', members: 1 }],
      titles: [{ extent: '/studio/eternal/duncan-hall', holder: "group 'duncan-hall'", outcome: 'held' }],
    });
    await run({ subcommand: 'provision', packId: 'world-seed' });
    expect(provision).toHaveBeenCalledWith('world-seed');
    const out = told.join('\n');
    expect(out).toContain('UNSTAFFED');
    expect(out).toContain('/studio/eternal/duncan-hall/groups/staff (1 member(s))');
    expect(out).toContain("/studio/eternal/duncan-hall — group 'duncan-hall' [held]");
    await run({ subcommand: 'provision' });
    rejected('pack-required');
  });

  it('status prints the staffing line and any title conflicts', async () => {
    vi.spyOn(PackApi, 'status').mockResolvedValue([
      {
        packId: 'p', discovered: true, refused: null, manifestVersion: '0.1.0', rung: 'data', code: null, dependsOn: [],
        maintainers: { group: 'p-maintainers', staffed: true },
        titleConflicts: ['/studio/x'],
        record: { version: '0.1.0', appliedAt: 'T', principal: 'bootstrap', status: 'applied', failure: null, pins: [], conflicts: [] },
      },
    ]);
    await run({ subcommand: 'status' });
    const out = told.join('\n');
    expect(out).toContain('maintainers: p-maintainers — staffed');
    expect(out).toContain('title conflict: /studio/x');
  });

  it('status names a delete that waits on what somebody keeps, with the count', async () => {
    vi.spyOn(PackApi, 'status').mockResolvedValue([
      {
        packId: 'p', discovered: true, refused: null, manifestVersion: '0.1.0', rung: 'data', code: null, dependsOn: [],
        maintainers: { group: 'p-maintainers', staffed: true },
        titleConflicts: [],
        record: {
          version: '0.1.0', appliedAt: 'T', principal: 'bootstrap', status: 'applied', failure: null, pins: [],
          conflicts: [
            { path: '/stuff/thing/old-tumbler', kind: 'domain', detectedAt: 'T', baselineHash: 'a', dbHash: 'a', packHash: '', reason: 'deleted-vs-kept', kept: 3 },
          ],
        },
      },
    ]);
    await run({ subcommand: 'status' });
    expect(told.join('\n')).toContain("/stuff/thing/old-tumbler — deleted-vs-kept: 3 in somebody's keeping (since T)");
  });

  it('sync <packId> → PackApi.sync; defaults to base-library', async () => {
    const sync = vi.spyOn(PackApi, 'sync').mockResolvedValue(OK);
    await run({ subcommand: 'sync', packId: 'species-and-names' });
    expect(sync).toHaveBeenCalledWith('species-and-names');
    expect(note).not.toHaveBeenCalled();
    await run({ subcommand: 'sync' });
    expect(sync).toHaveBeenLastCalledWith('base-library');
  });

  it('status [<packId>] → PackApi.status, and always prints the pin line', async () => {
    const status = vi.spyOn(PackApi, 'status').mockResolvedValue([
      {
        packId: 'p',
        discovered: true,
        refused: null,
        manifestVersion: '0.1.0',
        rung: 'data',
        code: null,
        dependsOn: [],
      maintainers: { group: 'base-library-maintainers', staffed: false },
      titleConflicts: [],
        record: {
          version: '0.1.0',
          appliedAt: 'T',
          principal: 'bootstrap',
          status: 'applied',
          failure: null,
          pins: [],
          conflicts: [
            {
              path: '/obj/x',
              kind: 'domain',
              detectedAt: 'T',
              baselineHash: 'a',
              dbHash: 'b',
              packHash: 'c',
              reason: 'both-changed',
            },
          ],
        },
      },
    ]);
    await run({ subcommand: 'status', packId: 'p' });
    expect(status).toHaveBeenCalledWith('p');
    const out = told.join('\n');
    expect(out).toContain('0 row(s) pinned');
    expect(out).toContain('pack diff p /obj/x');
    expect(out).toContain('pack resolve p /obj/x');
  });

  it('install --dry-run → PackApi.dryRun; install without it is rejected', async () => {
    const dry = vi.spyOn(PackApi, 'dryRun').mockResolvedValue({
      packId: 'p',
      actions: [{ op: 'update', key: '/obj/x', kind: 'domain' }],
      conflicts: [],
      pinnedSkipped: 0,
    });
    await run({ subcommand: 'install', packId: 'p', dryRun: true });
    expect(dry).toHaveBeenCalledWith('p');
    expect(told.join('\n')).toContain('nothing written');
    expect(note).not.toHaveBeenCalled();

    await run({ subcommand: 'install', packId: 'p' });
    rejected('install-is-boot');
    expect(dry).toHaveBeenCalledTimes(1);
  });

  it('diff renders the three labeled sections', async () => {
    vi.spyOn(PackApi, 'diff').mockResolvedValue({
      packId: 'p',
      entries: [
        {
          path: '/obj/x',
          kind: 'domain',
          baseline: { hash: 'sha256:a', body: 'data:\n  v: 0\n' },
          yours: { hash: 'sha256:b', body: 'data:\n  v: 2\n' },
          theirs: { hash: 'sha256:c', body: 'data:\n  v: 1\n' },
        },
      ],
    });
    await run({ subcommand: 'diff', packId: 'p', path: '/obj/x' });
    const out = told.join('\n');
    expect(out).toContain('— baseline (as installed) —');
    expect(out).toContain('— yours (database) —');
    expect(out).toContain('— theirs (pack file) —');
    expect(out).toContain('v: 2');
  });

  it('resolve: exactly one mode; --keep without --pin does not exist', async () => {
    const resolve = vi.spyOn(PackApi, 'resolve').mockResolvedValue(null);
    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x', keep: true });
    rejected('keep-without-pin');
    expect(told.join('\n')).toContain('keeping means claiming');
    expect(resolve).not.toHaveBeenCalled();

    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x', takePack: true, export: true });
    rejected('one-mode-required');
    expect(resolve).not.toHaveBeenCalled();

    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x' });
    rejected('one-mode-required');

    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x', keep: true, pin: true });
    expect(resolve).toHaveBeenLastCalledWith('p', '/obj/x', 'keep-pin');
    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x', export: true });
    expect(resolve).toHaveBeenLastCalledWith('p', '/obj/x', 'export');
    resolve.mockResolvedValue(OK);
    await run({ subcommand: 'resolve', packId: 'p', path: '/obj/x', takePack: true });
    expect(resolve).toHaveBeenLastCalledWith('p', '/obj/x', 'take-pack');
    expect(told.at(-1)).toContain('resolved (took the pack)');
  });

  it('pin / unpin forward to PackApi', async () => {
    const pin = vi.spyOn(PackApi, 'pin').mockResolvedValue(['/obj/x']);
    const unpin = vi.spyOn(PackApi, 'unpin').mockResolvedValue([]);
    await run({ subcommand: 'pin', packId: 'p', path: '/obj/x' });
    expect(pin).toHaveBeenCalledWith('p', '/obj/x');
    await run({ subcommand: 'unpin', packId: 'p', path: '/obj/x' });
    expect(unpin).toHaveBeenCalledWith('p', '/obj/x');
    expect(note).not.toHaveBeenCalled();
  });

  it('a sync failure emits controller-rejected', async () => {
    vi.spyOn(PackApi, 'sync').mockRejectedValue(new Error('requires class X'));
    await run({ subcommand: 'sync', packId: 'base-library' });
    rejected('sync-failed');
  });
});
