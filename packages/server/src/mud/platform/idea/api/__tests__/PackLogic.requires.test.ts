/**
 * The requires phase (content-packs wave 3, D4/D7): what the registries
 * grant a pack at install. Groups ensure-exist (adopt-by-name, never
 * re-owned); the maintainers group is PM-owned and empty after a
 * bootstrap install (UNSTAFFED); titles are granted / kept / re-granted
 * (title drift) / conflicted through `ParcelApi.grant`; a row
 * extending a left-out row absent from the store fails at `sold-parent`; the NPC-only membership fence,
 * the declared-group and shipped-organization rules and coverage all fail
 * at `requires-kernel` before any write; the bounded reconcile skips a
 * row whose extent was sold; a non-bootstrap principal must hold the
 * covering title; an unknown manifest key fails at `read`.
 *
 * The group and parcel registries are in-memory stores behind spies on
 * `GroupApi` / `ParcelApi` — the installer reaches them only through
 * those seams.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PackApi } from '../../../../api/pack';
import { GroupApi } from '../../../../api/group';
import { AccessApi } from '../../../../api/access';
import { StuffApi } from '../../../../api/stuff';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { Idea } from '../../../../lib/stuff/Idea';
import { OrganizationMixin } from '../../../../lib/employment/Organization';
import Avatar from '../../../agent/PrimaryAvatar';
import { makeStuffAtPath, withRootContext } from '../../../../lib/security/__tests__/test-setup';
import {
  store,
  stubPersist,
  stubClassResolution,
  quietConsole,
  recordOf,
  contentRows,
  writePack,
  cleanupPacks,
  groups,
  parcels,
} from './pack-harness';

class OrganizationEntity extends OrganizationMixin(Idea) {}

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  stubPersist();
  stubClassResolution();
  quietConsole();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
  StuffApi.clearAll();
});

const ROW = (rel: string) => ({ rel, data: { name: rel } });

describe('the requires phase — groups (paths D5, D6)', () => {
  it('a maintainers group per pack at <root>/groups/maintainers, its pen the PM office; declared groups filed at their paths, each its own path granted to its holder', async () => {
    const root = writePack('hills', [ROW('studio/hills/gate.yaml')], {
      manifest: {
        requires: {
          groups: [
            { path: '/studio/hills/groups/hinkley-hills', purpose: 'the Improvement District' },
            { path: '/studio/hills/groups/wardens', purpose: 'the gate wardens', holder: { office: 'prime-minister' } },
          ],
          title: [{ extent: '/studio/hills' }],
        },
      },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.requires.groupsCreated).toEqual([
      '/studio/hills/groups/hinkley-hills',
      '/studio/hills/groups/wardens',
      '/hills/groups/maintainers',
    ]);
    expect(r!.requires.groupsFound).toEqual([]);
    const held = (extent: string) => parcels.find((p) => p.extent === extent)?.owner;
    // No holder: the maintainers — a group, so the PM's office (the roll never holds its own pen).
    expect(held('/studio/hills/groups/hinkley-hills')).toEqual({ kind: 'office', office: 'prime-minister' });
    expect(held('/studio/hills/groups/wardens')).toEqual({ kind: 'office', office: 'prime-minister' });
    expect(held('/hills/groups/maintainers')).toEqual({ kind: 'office', office: 'prime-minister' });
    expect(held('/studio/hills')).toEqual({ kind: 'group', path: '/hills/groups/maintainers' });
    expect(r!.staffed).toBe(false);
    // The record remembers what was applied.
    const rec = recordOf('hills')!;
    expect(rec.maintainers).toEqual({ group: '/hills/groups/maintainers' });
    expect(rec.requires.groups.map((g) => g.path)).toEqual(['/studio/hills/groups/hinkley-hills', '/studio/hills/groups/wardens']);
  });

  it('a second install FINDS every group at its path', async () => {
    const root = writePack('hills', [ROW('studio/hills/gate.yaml')], {
      manifest: { requires: { groups: [{ path: '/studio/hills/groups/hinkley-hills', purpose: 'p' }], title: [{ extent: '/studio/hills' }] } },
    });
    await PackApi.install([root]);
    const [r] = await PackApi.install([root]);
    expect(r!.requires.groupsCreated).toEqual([]);
    expect(r!.requires.groupsFound).toEqual(['/studio/hills/groups/hinkley-hills', '/hills/groups/maintainers']);
    expect(r!.requires.titlesKept).toContain('/studio/hills');
  });

  it('a staffed maintainers group reports staffed', async () => {
    const root = writePack('hills', [ROW('studio/hills/gate.yaml')], {
      manifest: { requires: { title: [{ extent: '/studio/hills' }] } },
    });
    groups.push({ path: '/hills/groups/maintainers', members: [{ id: '/platform/agent/Avatar/a', role: 'member' }] });
    const [r] = await PackApi.install([root]);
    expect(r!.staffed).toBe(true);
    expect(r!.requires.groupsFound).toEqual(['/hills/groups/maintainers']);
  });

  it('⭐ P29: a group outside the pack\'s root and every root it claims is refused', async () => {
    const root = writePack('hills', [ROW('studio/hills/gate.yaml')], {
      manifest: { requires: { groups: [{ path: '/compact/committees/mine', purpose: 'p' }], title: [{ extent: '/studio/hills' }] } },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('requires-kernel');
    expect(r!.failure?.error).toMatch(/under neither its root/);
  });

  it('a group named by a word, not a path, is a manifest error', async () => {
    const root = writePack('hills', [ROW('studio/hills/gate.yaml')], {
      manifest: { requires: { groups: [{ name: 'wardens', purpose: 'p' }], title: [{ extent: '/studio/hills' }] } },
    });
    await expect(PackApi.install([root])).rejects.toThrow(/needs an absolute 'path'/);
  });
});

describe('the requires phase — the NPC-only membership fence', () => {
  const manifestWith = (id: string) => ({
    requires: {
      groups: [{ path: '/studio/eternal/duncan-hall/groups/staff', purpose: "the landlord's staff", members: [{ id, role: 'member' }] }],
      title: [{ extent: '/studio/eternal/duncan-hall', holder: { group: '/studio/eternal/duncan-hall/groups/staff' } }],
    },
  });

  it('an NPC row under the pack\'s own claim is enrolled (idempotently)', async () => {
    const root = writePack('world-seed', [ROW('studio/eternal/duncan-hall/npc/katie.yaml')], {
      manifest: manifestWith('/studio/eternal/duncan-hall/npc/katie'),
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.requires.membersAdded).toEqual(['/studio/eternal/duncan-hall/groups/staff:/studio/eternal/duncan-hall/npc/katie']);
    const [again] = await PackApi.install([root]);
    expect(again!.requires.membersAdded).toEqual([]);
    expect(groups.find((g) => g.path === '/studio/eternal/duncan-hall/groups/staff')?.members).toHaveLength(1);
  });

  it('a /platform/agent/Avatar/<id> is refused — a pack may not enroll a person', async () => {
    const root = writePack('world-seed', [ROW('studio/eternal/duncan-hall/npc/katie.yaml')], {
      manifest: manifestWith('/platform/agent/Avatar/founder'),
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure?.step).toBe('requires-kernel');
    expect(r!.failure?.error).toMatch(/may only enroll NPC rows it ships/);
    expect(contentRows()).toHaveLength(0);
    expect(groups).toHaveLength(0);
  });

  it('an NPC the pack ships OUTSIDE its own claim is refused', async () => {
    const root = writePack('world-seed', [ROW('studio/terminus/npc/clerk.yaml'), ROW('studio/eternal/duncan-hall/lobby.yaml')], {
      manifest: {
        requires: {
          groups: [{ path: '/studio/eternal/duncan-hall/groups/staff', purpose: 'p', members: [{ id: '/studio/terminus/npc/clerk' }] }],
          title: [{ extent: '/studio/eternal/duncan-hall', holder: { group: '/studio/eternal/duncan-hall/groups/staff' } }, { extent: '/studio/terminus' }],
        },
      },
    });
    const [r] = await PackApi.install([root]);
    // The row is under /studio/terminus, which the pack claims — but the
    // fence demands the pack's own claims cover it, which /studio/terminus does.
    expect(r!.failure).toBeNull();
    const bad = writePack('world-seed-2', [ROW('studio/terminus/npc/clerk.yaml')], {
      manifest: {
        requires: {
          groups: [{ path: '/studio/eternal/groups/g', purpose: 'p', members: [{ id: '/studio/terminus/npc/clerk' }] }],
          title: [{ extent: '/studio/eternal' }],
        },
      },
    });
    const [r2] = await PackApi.install([bad]);
    expect(r2!.failure?.step).toBe('requires-kernel');
    expect(r2!.failure?.error).toMatch(/outside every extent the pack itself claims/);
  });
});

describe('the requires phase — titles', () => {
  it('grants on a fresh store to the maintainers by default; a named group must be declared', async () => {
    const root = writePack('lounge', [ROW('stuff/idea/lounge/bar.yaml')], {
      manifest: {
        maintainers: '/studio/lounge/groups/lounge',
        requires: { groups: [{ path: '/studio/lounge/groups/lounge', purpose: 'the lounge team' }], title: [{ extent: '/stuff/idea/lounge' }, { extent: '/studio/lounge', holder: { group: '/studio/lounge/groups/lounge' } }] },
      },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.requires.titlesGranted).toEqual(['/studio/lounge/groups/lounge', '/stuff/idea/lounge', '/studio/lounge']);
    expect(parcels).toEqual([
      // ⭐ The group's own path: its pen the PM's office, never the roll's own members (D6).
      { extent: '/studio/lounge/groups/lounge', owner: { kind: 'office', office: 'prime-minister' } },
      { extent: '/stuff/idea/lounge', owner: { kind: 'group', path: '/studio/lounge/groups/lounge' } },
      { extent: '/studio/lounge', owner: { kind: 'group', path: '/studio/lounge/groups/lounge' } },
    ]);
    const undeclared = writePack('lounge-2', [ROW('stuff/thing/lounge2/bar.yaml')], {
      manifest: { requires: { title: [{ extent: '/stuff/thing/lounge2', holder: { group: '/stuff/thing/lounge2/groups/nobody' } }] } },
    });
    const [r2] = await PackApi.install([undeclared]);
    expect(r2!.failure?.step).toBe('requires-kernel');
    expect(r2!.failure?.error).toMatch(/group '\/stuff\/thing\/lounge2\/groups\/nobody'/);
  });

  it('a claim a dependsOn pack declares the group for is admitted (the annex knows the host)', async () => {
    const platform = writePack('platform', [ROW('stuff/thing/x.yaml')], {
      manifest: { requires: { groups: [{ path: '/stuff/committees/soul', purpose: 'the soul committee' }], title: [{ extent: '/stuff' }] } },
    });
    const expression = writePack('expression', [ROW('expression/thing/wave.yaml')], {
      dependsOn: ['platform'],
      manifest: { maintainers: '/stuff/committees/soul', requires: { title: [{ extent: '/expression', holder: { group: '/stuff/committees/soul' } }] } },
    });
    const results = await PackApi.install([expression, platform]);
    expect(results.map((r) => r.packId)).toEqual(['platform', 'expression']);
    expect(results[1]!.failure).toBeNull();
    expect(parcels.find((p) => p.extent === '/expression')?.owner).toEqual({ kind: 'group', path: '/stuff/committees/soul' });
  });

  it('kept on a same-holder claim; two packs naming one extent with one holder never conflict', async () => {
    const a = writePack('a', [ROW('studio/lounge/x.yaml')], {
      manifest: { requires: { groups: [{ path: '/studio/lounge/groups/lounge', purpose: 'p' }], title: [{ extent: '/studio/lounge', holder: { group: '/studio/lounge/groups/lounge' } }] } },
    });
    const b = writePack('b', [ROW('studio/lounge/y.yaml')], {
      dependsOn: ['a'],
      manifest: { requires: { title: [{ extent: '/studio/lounge', holder: { group: '/studio/lounge/groups/lounge' } }] } },
    });
    const [ra, rb] = await PackApi.install([a, b]);
    expect(ra!.requires.titlesGranted).toEqual(['/studio/lounge/groups/lounge', '/a/groups/maintainers', '/studio/lounge']);
    expect(rb!.requires.titlesKept).toEqual(['/studio/lounge']);
    expect(rb!.requires.titleConflicts).toEqual([]);
    const [ra2, rb2] = await PackApi.install([a, b]);
    expect(ra2!.requires.titlesKept).toEqual(['/studio/lounge/groups/lounge', '/a/groups/maintainers', '/studio/lounge']);
    expect(rb2!.requires.titlesKept).toEqual(['/b/groups/maintainers', '/studio/lounge']);
  });

  it('a foreign holder who BOUGHT it → a `title` conflict: recorded, diagnosed, the title untouched', async () => {
    parcels.push({ extent: '/studio/lounge', owner: { kind: 'group', path: '/test/groups/terminus' }, bought: true });
    const root = writePack('lounge', [ROW('studio/lounge/x.yaml')], {
      manifest: { requires: { groups: [{ path: '/studio/lounge/groups/lounge', purpose: 'p' }], title: [{ extent: '/studio/lounge', holder: { group: '/studio/lounge/groups/lounge' } }] } },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.requires.titleConflicts).toEqual(['/studio/lounge']);
    expect(r!.conflicts).toEqual(['/studio/lounge']);
    expect(parcels[0]!.owner).toEqual({ kind: 'group', path: '/test/groups/terminus' });
    const rec = recordOf('lounge')!;
    expect(rec.conflicts[0]).toMatchObject({ path: '/studio/lounge', kind: 'title', reason: 'title' });
    expect(DiagnosticApi.record).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'pack.lounge', message: expect.stringMatching(/title conflict at \/studio\/lounge/) }),
    );
    // The domain row itself was left out, named with who holds its extent.
    expect(r!.requires.skippedSold).toEqual([{ path: '/studio/lounge/x', heldBy: "group '/test/groups/terminus'" }]);
    expect(contentRows()).toHaveLength(0);
  });

  it('⭐ title drift (#46): a group that only ever held it by a pack\'s grant → re-granted, and no row is left out', async () => {
    parcels.push({ extent: '/stuff/thing/studio', owner: { kind: 'group', path: '/test/groups/platform-maintainers-former' } });
    const root = writePack('platform', [ROW('stuff/thing/studio/x.yaml')], {
      manifest: { requires: { title: [{ extent: '/stuff/thing/studio' }] } },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(r!.requires.titlesRegranted).toEqual(['/stuff/thing/studio']);
    expect(r!.requires.titleConflicts).toEqual([]);
    expect(r!.conflicts).toEqual([]);
    expect(parcels[0]!.owner).toEqual({ kind: 'group', path: '/platform/groups/maintainers' });
    expect(r!.requires.skippedSold).toEqual([]);
    expect(contentRows().map((c) => c.path)).toEqual(['/stuff/thing/studio/x']);
    // The next install keeps it.
    const [again] = await PackApi.install([root]);
    expect(again!.requires.titlesKept).toEqual(['/platform/groups/maintainers', '/stuff/thing/studio']);
    expect(again!.requires.titlesRegranted).toEqual([]);
  });

  it('an organization maintainer must be a shipped row; its titles are granted to it; the head alone is unstaffed', async () => {
    // (`/stuff/thing/executive` stands in for `/compact/executive/organization/prime-minister`: the top-level
    // template walk widens at step 4; the rule under test is the same.)
    const unshipped = writePack('platform', [ROW('stuff/thing/x.yaml')], {
      manifest: { maintainers: { organization: '/stuff/thing/executive' }, requires: { title: [{ extent: '/stuff' }] } },
    });
    const [r1] = await PackApi.install([unshipped]);
    expect(r1!.failure?.step).toBe('requires-kernel');
    expect(r1!.failure?.error).toMatch(/names organization '\/stuff\/thing\/executive' as its maintainers/);

    const shipped = writePack('platform-2', [ROW('stuff/thing/x.yaml'), ROW('stuff/thing/executive.yaml')], {
      manifest: {
        maintainers: { organization: '/stuff/thing/executive' },
        requires: { title: [{ extent: '/stuff' }, { extent: '/compact' }, { extent: '/blueprints', holder: { organization: '/stuff/thing/executive' } }] },
      },
    });
    const singleton = vi.spyOn(StuffApi, 'singleton').mockImplementation(async (path: string) => {
      const org = makeStuffAtPath(() => new OrganizationEntity(), path);
      org.appointingAuthority = { kind: 'office', office: 'prime-minister' };
      return org as never;
    });
    const [r2] = await PackApi.install([shipped]);
    expect(r2!.failure).toBeNull();
    expect(singleton).toHaveBeenCalledWith('/stuff/thing/executive');
    expect(r2!.requires.titlesGranted).toEqual(['/stuff', '/compact', '/blueprints']);
    for (const p of parcels) expect(p.owner).toEqual({ kind: 'organization', templatePath: '/stuff/thing/executive' });
    expect(r2!.requires.groupsCreated).toEqual([]);
    expect(r2!.staffed).toBe(false);
    expect(recordOf('platform-2')!.maintainers).toEqual({ organization: '/stuff/thing/executive' });
  });
});

describe('the requires phase — a claim states its readers (bodies D153, G-B5)', () => {
  it('⭐ readers: private is set on the claimed extent once its holder stands; a claim without it sets nothing', async () => {
    const set = vi.spyOn(AccessApi, 'setReadersForClaim').mockResolvedValue(undefined);
    const root = writePack('guildish', [ROW('stuff/thing/x.yaml')], {
      manifest: { requires: { title: [{ extent: '/stuff' }, { extent: '/stuff/guild', readers: 'private' }] } },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(set.mock.calls).toEqual([['/stuff/guild', 'private']]);
  });

  it('a readers word that is neither fails at read', async () => {
    const bad = writePack('d', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff', readers: 'members' }] } } });
    await expect(PackApi.install([bad])).rejects.toThrow(/readers must be private or public/);
  });
});

describe('the requires phase — coverage and the bounded reconcile', () => {
  it('a row outside every claim fails at requires-kernel; a row under a dependsOn host\'s claim passes', async () => {
    const stray = writePack('stray', [ROW('stuff/thing/gear/hat.yaml'), ROW('studio/elsewhere/x.yaml')], {
      manifest: { requires: { title: [{ extent: '/stuff/thing/gear' }] } },
    });
    const [r] = await PackApi.install([stray]);
    expect(r!.failure?.step).toBe('requires-kernel');
    expect(r!.failure?.error).toMatch(/row \/studio\/elsewhere\/x is outside every extent/);
    expect(contentRows()).toHaveLength(0);

    const platform = writePack('platform', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff' }] } } });
    const annex = writePack('generic-objects', [ROW('stuff/thing/Campfire.yaml'), ROW('stuff/thing/gear/hat.yaml')], {
      dependsOn: ['platform'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/gear' }] } },
    });
    const [rp, ra] = await PackApi.install([platform, annex]);
    expect(rp!.failure).toBeNull();
    expect(ra!.failure).toBeNull();
    expect(ra!.inserted.sort()).toEqual(['/stuff/thing/Campfire', '/stuff/thing/gear/hat']);
  });

  it('a pack whose whole host chain claims nothing passes coverage vacuously (pre-wave-3 shape)', async () => {
    const root = writePack('nature', [ROW('nature/idea/material/x.yaml')]);
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    // Only its own maintainers group's path — the pen over the roll (paths D6).
    expect(r!.requires.titlesGranted).toEqual(['/nature/groups/maintainers']);
    expect(r!.requires.groupsCreated).toEqual(['/nature/groups/maintainers']);
  });

  it('a sold extent\'s rows are skipped-and-counted, never written; the host\'s holder still counts', async () => {
    parcels.push({ extent: '/stuff/thing/gear/lot', owner: { kind: 'player', templatePath: '/platform/agent/Avatar/buyer' } });
    const platform = writePack('platform', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff' }] } } });
    const annex = writePack('generic-objects', [ROW('stuff/thing/gear/hat.yaml'), ROW('stuff/thing/gear/lot/tent.yaml')], {
      dependsOn: ['platform'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/gear' }] } },
    });
    const [, ra] = await PackApi.install([platform, annex]);
    expect(ra!.failure).toBeNull();
    expect(ra!.requires.skippedSold).toEqual([
      { path: '/stuff/thing/gear/lot/tent', heldBy: "player '/platform/agent/Avatar/buyer'" },
    ]);
    expect(ra!.inserted).toEqual(['/stuff/thing/gear/hat']);
    expect(contentRows().map((c) => c.path).sort()).toEqual(['/stuff/thing/gear/hat', '/stuff/thing/x']);
  });

  it('⭐ a row that extends a left-out row absent from the store fails ITS pack\'s install, naming both (#46)', async () => {
    parcels.push({ extent: '/stuff/thing/gear/lot', owner: { kind: 'player', templatePath: '/platform/agent/Avatar/buyer' } });
    const platform = writePack('platform', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff' }] } } });
    const annex = writePack('generic-objects', [ROW('stuff/thing/gear/lot/tent.yaml')], {
      dependsOn: ['platform'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/gear' }] } },
    });
    const world = writePack('world-seed', [{ rel: 'stuff/thing/camp/tent-pitched.yaml', data: { name: 'pitched' }, extends: '/stuff/thing/gear/lot/tent' }], {
      dependsOn: ['platform', 'generic-objects'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/camp' }] } },
    });
    const [, ra, rw] = await PackApi.install([platform, annex, world]);
    expect(ra!.failure).toBeNull();
    expect(ra!.requires.skippedSold.map((s) => s.path)).toEqual(['/stuff/thing/gear/lot/tent']);
    expect(rw!.failure?.step).toBe('sold-parent');
    expect(rw!.failure?.error).toMatch(
      /\/stuff\/thing\/camp\/tent-pitched extends \/stuff\/thing\/gear\/lot\/tent, which is left out \(its extent is held by player '\/platform\/agent\/Avatar\/buyer'\)/,
    );
    expect(contentRows().map((c) => c.path)).not.toContain('/stuff/thing/camp/tent-pitched');
  });

  it('a left-out parent still in the store (written before the sale) is no failure: the child resolves', async () => {
    const platform = writePack('platform', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff' }] } } });
    const annex = writePack('generic-objects', [ROW('stuff/thing/gear/lot/tent.yaml')], {
      dependsOn: ['platform'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/gear' }] } },
    });
    const world = writePack('world-seed', [{ rel: 'stuff/thing/camp/tent-pitched.yaml', data: { name: 'pitched' }, extends: '/stuff/thing/gear/lot/tent' }], {
      dependsOn: ['platform', 'generic-objects'],
      manifest: { requires: { title: [{ extent: '/stuff/thing/camp' }] } },
    });
    await PackApi.install([platform, annex, world]);
    // Sold after the first install: the tent row stays in the store.
    parcels.push({ extent: '/stuff/thing/gear/lot', owner: { kind: 'player', templatePath: '/platform/agent/Avatar/buyer' } });
    const [, ra, rw] = await PackApi.install([platform, annex, world]);
    expect(ra!.requires.skippedSold.map((s) => s.path)).toEqual(['/stuff/thing/gear/lot/tent']);
    expect(rw!.failure).toBeNull();
  });
});

describe('the requires phase — the non-bootstrap precondition', () => {
  it('a person syncing a pack must hold the covering title of every claim', async () => {
    const root = writePack('lounge', [ROW('studio/lounge/x.yaml')], {
      manifest: { requires: { title: [{ extent: '/studio/lounge' }] } },
    });
    const actor = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/dev');
    actor.setPlayerId('dev');
    const can = vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    await expect(
      withRootContext(null, 'pack.test', () => {
        ExecutionContextApi.tagActingAuthor(actor);
        return PackApi.sync('lounge', root);
      }),
    ).rejects.toThrow(/claims '\/studio\/lounge', which \/platform\/agent\/Avatar\/dev does not hold/);
    expect(can).toHaveBeenCalledWith(actor, 'write-template', '/studio/lounge');
    expect(parcels).toEqual([]);
    can.mockResolvedValue(true);
    const r = await withRootContext(null, 'pack.test', () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return PackApi.sync('lounge', root);
    });
    expect(r.requires.titlesGranted).toEqual(['/lounge/groups/maintainers', '/studio/lounge']);
  });
});

describe('the ground a manifest names', () => {
  const host = (): string => writePack('host', [ROW('host/thing/h.yaml')], { root: '/host', manifest: { registers: ['/host/roll'], requires: { title: [{ extent: '/host' }] } } });

  it('⭐ ground that is another pack\'s stops the install of the pack that names it, by name, and a register does not', async () => {
    const thief = writePack('thief', [ROW('thief/thing/t.yaml')], { root: '/thief', dependsOn: ['host'], manifest: { grounds: { x: '/host/thing' } } });
    const clerk = writePack('clerk', [ROW('clerk/thing/c.yaml')], { root: '/clerk', dependsOn: ['host'], manifest: { grounds: { roll: '/host/roll' }, requires: { title: [{ extent: '/clerk' }] } } });
    const results = await PackApi.install([host(), thief, clerk]);
    const of = (id: string) => results.find((r) => r.packId === id)!;
    expect(of('host').failure).toBeNull();
    expect(of('thief').failure?.error).toBe("PackApi: pack 'thief': grounds: 'x' (/host/thing) is not this pack's: /host is host's");
    expect(of('clerk').failure).toBeNull();
    expect(store.rows.some((r) => r.path === '/thief/thing/t')).toBe(false);
  });
});

describe('the manifest', () => {
  // A manifest is read at discovery, before any pack is reconciled — a
  // malformed one throws out of `install` (nothing is written), exactly
  // as a malformed `dependsOn` did in wave 2.
  it('an unknown key fails at read', async () => {
    const root = writePack('typo', [ROW('stuff/thing/x.yaml')], { manifest: { requries: {} } });
    await expect(PackApi.install([root])).rejects.toThrow(
      /unknown key 'requries' \(known: id, version, description, root, grounds, registers, requires, boot, maintainers, testOnly\)/,
    );
    expect(store.rows.filter((x) => x.__col === 'content')).toHaveLength(0);
  });

  it('a group without a purpose, a malformed holder and an unknown landUse fail at read', async () => {
    const noPurpose = writePack('a', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { groups: [{ path: '/a/groups/g' }] } } });
    await expect(PackApi.install([noPurpose])).rejects.toThrow(/group '\/a\/groups\/g' needs a 'purpose'/);
    const badHolder = writePack('b', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff', holder: { player: 'x' } }] } } });
    await expect(PackApi.install([badHolder])).rejects.toThrow(/holder must be/);
    const badUse = writePack('c', [ROW('stuff/thing/x.yaml')], { manifest: { requires: { title: [{ extent: '/stuff', landUse: 'spaceport' }] } } });
    await expect(PackApi.install([badUse])).rejects.toThrow(/unknown landUse 'spaceport'/);
  });

  it('⭐ whose coffers ground uses: `own` or another\'s extent, and a list of extents that may use its own; anything else fails at read (alpha-money D3)', async () => {
    const claim = (more: object) => ({ manifest: { requires: { title: [{ extent: '/stuff', ...more }] } } });
    for (const coffers of ['ours', '/stuff', '', 7]) {
      const root = writePack('d', [ROW('stuff/thing/x.yaml')], claim({ coffers }));
      await expect(PackApi.install([root]), String(coffers)).rejects.toThrow(/title '\/stuff' has a malformed coffers \(expected/);
    }
    for (const coffersServe of ['/world', ['world'], [7]]) {
      const root = writePack('d', [ROW('stuff/thing/x.yaml')], claim({ coffersServe }));
      await expect(PackApi.install([root]), String(coffersServe)).rejects.toThrow(/malformed coffersServe/);
    }
    const root = writePack('d', [ROW('stuff/thing/x.yaml')], claim({ coffers: 'own', coffersServe: ['/world'] }));
    expect((await PackApi.install([root]))[0]!.failure).toBeNull();
    expect(recordOf('d')!.requires.title[0]).toMatchObject({ coffers: 'own', coffersServe: ['/world'] });
  });
});

describe('the requires phase on an EMPTY store (the first boot ever; every boot after a drop)', () => {
  it('the pack that ships /platform/idea/registry/GroupRegistry + /platform/idea/registry/ParcelRegistry writes them BEFORE its first ensureGroup, and the planner normalizes them', async () => {
    const seen: string[][] = [];
    const original = GroupApi.ensureGroup.bind(GroupApi);
    vi.spyOn(GroupApi, 'ensureGroup').mockImplementation(async (path, init) => {
      seen.push(contentRows().map((r) => String(r.path)).sort());
      return original(path, init);
    });
    const root = writePack(
      'platform',
      [
        { rel: 'platform/idea/registry/GroupRegistry.yaml', class: '/platform/idea/registry/GroupRegistry', data: {} },
        { rel: 'platform/idea/registry/ParcelRegistry.yaml', class: '/platform/idea/registry/ParcelRegistry', data: {} },
        ROW('platform/idea/x.yaml'),
      ],
      { manifest: { requires: { groups: [{ path: '/platform/groups/g', purpose: 'p', holder: { office: 'prime-minister' } }], title: [{ extent: '/platform' }] } } },
    );
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    // Every ensureGroup call (the maintainers group, then `g`) saw both registry rows already in the store.
    expect(seen.length).toBeGreaterThan(0);
    for (const rows of seen) expect(rows).toEqual(expect.arrayContaining(['/platform/idea/registry/GroupRegistry', '/platform/idea/registry/ParcelRegistry']));
    // Pre-written, stamped, identical to the file: normalized (a baseline), not inserted twice.
    expect(r!.inserted).toEqual(['/platform/idea/x']);
    expect(r!.normalized).toBe(2);
    expect(recordOf('platform')!.rows['/platform/idea/registry/GroupRegistry']).toBeDefined();
    // Stamped by the pack, once.
    expect(contentRows().filter((c) => c.path === '/platform/idea/registry/GroupRegistry')).toHaveLength(1);
    expect(contentRows().find((c) => c.path === '/platform/idea/registry/GroupRegistry')!.sourcePack).toBe('platform');
  });

  it('a pack that does NOT ship the registries writes nothing for them', async () => {
    const root = writePack('other', [ROW('stuff/thing/y.yaml')], {
      manifest: { requires: { groups: [{ path: '/other/groups/g', purpose: 'p', holder: { office: 'prime-minister' } }] } },
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    expect(contentRows().map((c) => c.path)).toEqual(['/stuff/thing/y']);
  });
});
