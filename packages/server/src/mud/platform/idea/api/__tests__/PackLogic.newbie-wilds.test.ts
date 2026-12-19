/**
 * The newbie-wilds pack (pack-installer W1.10) — the installer proven on
 * REAL content: the fourth shipped pack, 24 `/world/newbie-wilds/…`
 * rows under the widened `content/world/` template root.
 *
 * ⚠ Scaffolding, not precedent (slate A32.2): by ring discipline the
 * installer's own tests run against ugly fixture packs and a pack's
 * installability checks live in the pack's ring-2 suite. This real-root
 * test is accepted this cycle to prove the installer on real content
 * and is marked for relocation when ring 2 exists.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import { dirname, join, relative } from 'path';
import { cpSync, mkdirSync, readFileSync, readdirSync } from 'fs';
import YAML from 'yaml';
import { PackApi } from '../../../../api/pack';
import type { PackReconcileResult } from '../../../../api/pack';
import {
  HYDRATOR,
  store,
  stubPersist,
  quietConsole,
  contentRows,
  recordOf,
  writePack,
  writeDomainFile,
  cleanupPacks,
} from './pack-harness';

// ⭐ The newbie-wilds pack folded into `test-fixtures` (launch-world-fold
// W1). Its rows are still real, so this test rebuilds the old pack in a
// tmp dir from them — the installer is still proven on real content, and
// the subject is still the frontier's own rows, not the whole test world.
const FIXTURES = join(
  dirname(createRequire(import.meta.url).resolve('@saxonberg/content-test-fixtures/package.json')),
  'content',
);
const CONTENT = FIXTURES;

/** The old newbie-wilds pack, rebuilt from its folded rows. */
function wildsPack(): string {
  const root = writePack('newbie-wilds', [], {
    dependsOn: ['generic-objects', 'platform'],
    manifest: {
      requires: {
        groups: [{ path: '/world/newbie-wilds/groups/newbie-wilds', purpose: "the frontier's own body" }],
        title: [{ extent: '/world/newbie-wilds', holder: { group: '/world/newbie-wilds/groups/newbie-wilds' } }],
      },
    },
  });
  cpSync(join(FIXTURES, 'world', 'newbie-wilds'), join(root, 'content', 'world', 'newbie-wilds'), { recursive: true });
  mkdirSync(join(root, 'content', 'stuff', 'idea', 'Watercourse'), { recursive: true });
  cpSync(
    join(FIXTURES, 'stuff', 'idea', 'Watercourse', 'steading.yaml'),
    join(root, 'content', 'stuff', 'idea', 'Watercourse', 'steading.yaml'),
  );
  return root;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  warn = quietConsole().warn;
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

describe('the widened domain-kind walk', () => {
  it('a fixture file under content/world/ reconciles to /world/…', async () => {
    const root = writePack('p', []);
    writeDomainFile(root, { rel: 'world/x/y.yaml', class: '/platform/thing/Thing', data: { name: 'y' } });
    vi.spyOn(await import('../../../../api/stuff').then((m) => m.StuffApi), 'loadClassByPath')
      .mockResolvedValue(class {} as never);
    const [r] = await PackApi.install([root]);
    expect(r!.inserted).toEqual(['/world/x/y']);
    expect(contentRows()[0]!.path).toBe('/world/x/y');
  });
});

describe('the newbie-wilds pack (real root, real class resolution)', () => {
  /**
   * ⭐ This pack's people `extends:` the person kind, which
   * `generic-objects` ships — and a parent row must be in the INSTALL
   * SET, not merely in the store, because packs reconcile in topological
   * order. The real boot installs both; so does this test. The parent is
   * a one-row stand-in under the owning pack's id rather than the whole
   * 121-row pack, because the subject here is newbie-wilds.
   */
  const withParent = async (): Promise<PackReconcileResult> => {
    const parent = writePack('generic-objects', [
      {
        rel: 'stuff/agent/person.yaml',
        class: '/platform/agent/Extra',
        data: {},
      },
      // …and the wolf extends the ANIMAL kind (agent-rows W2).
      {
        rel: 'stuff/agent/animal.yaml',
        class: '/platform/agent/Beast',
        data: {},
      },
      // …and the steading's places extend two construction kinds
      // (place-rows W2): its open places `open-ground`, its roofless stone
      // buildings `stone-steading`.
      {
        rel: 'stuff/place/open-ground.yaml',
        class: '/platform/place/Location',
        data: { enclosure: 'none', roof: 'none', _biomePath: '/stuff/idea/biome/outdoor/baseline' },
      },
      {
        rel: 'stuff/place/stone-steading.yaml',
        class: '/platform/place/Location',
        data: { roof: 'none' },
      },
    // ⭐ It depends on the platform, as the real one does: without that its
    // rows sit under the platform's `/stuff` claim held by nobody in its
    // holder set, and the install leaves them out — which the sold-parent
    // check now refuses for every row that extends them.
    ], { dependsOn: ['platform'] });
    // ⭐ The steading pond's watercourse (size and carrying W6) is a COMMONS
    // row (`/stuff/idea/Watercourse/steading`), covered at boot by the
    // platform pack's `/stuff` claim through newbie-wilds' dependency on it —
    // so the platform stands in here too, claiming only that.
    const platform = writePack('platform', [
      { rel: 'stuff/thing/stand-in.yaml', class: '/platform/thing/Thing', data: { shortDescription: 'stand-in' } },
    ], {
      manifest: {
        requires: {
          groups: [{ path: '/stuff/groups/commons', purpose: 'the commons' }],
          title: [{ extent: '/stuff', holder: { group: '/stuff/groups/commons' } }],
        },
      },
    });
    const results = await PackApi.install([platform, parent, wildsPack()]);
    return results.find((x) => x.packId === 'newbie-wilds')!;
  };
  /** The pack's own rows — the parent stand-in is not one of them. */
  const ownRows = (): ReturnType<typeof contentRows> =>
    contentRows().filter((row) => String(row.path).startsWith('/world/newbie-wilds'));

  it('empty store → 36 inserted, 36 domain baselines', async () => {
    const r = await withParent();
    expect(r.failure).toBeNull();
    expect(r.packId).toBe('newbie-wilds');
    // 35 `/world/newbie-wilds` rows (the steading added eleven — its lookout ladder) + the pond's
    // commons watercourse.
    expect(r.inserted).toHaveLength(36);
    expect(r.inserted).toContain('/stuff/idea/Watercourse/steading');
    expect(r.inserted).toContain('/world/newbie-wilds/crossroads/hub');
    expect(r.inserted).toContain('/world/newbie-wilds/agent/wolf');
    expect(r.inserted.filter((p) => p.startsWith('/world/newbie-wilds'))).toHaveLength(35);
    expect(ownRows().every((row) => row.sourcePack === 'newbie-wilds')).toBe(true);
    const rec = recordOf('newbie-wilds')!;
    expect(Object.keys(rec.rows)).toHaveLength(36);
    expect(Object.values(rec.rows).every((b) => b.kind === 'domain')).toBe(true);
  });

  it('a store holding UNSTAMPED rows at the pack\'s paths refuses the pack — nothing is adopted', async () => {
    // Rows nobody stamped, at the pack's own paths, built from the real files.
    let n = 0;
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (!entry.endsWith('.yaml')) {
          walk(full);
          continue;
        }
        const doc = YAML.parse(readFileSync(full, 'utf-8')) as Record<string, unknown>;
        store.rows.push({
          _id: `seed-${++n}`,
          path: '/' + relative(CONTENT, full).replace(/\.yaml$/, ''),
          class: doc.class as string,
          data: (doc.data as Record<string, unknown>) ?? {},
          __col: 'content',
        });
      }
    };
    walk(join(CONTENT, 'world', 'newbie-wilds'));
    expect(n).toBe(35);

    const r = await withParent();
    expect(r.failure?.step).toBe('reconcile');
    expect(r.failure?.error).toMatch(/no sourcePack stamp/);
    // Untouched: the same 35 rows, none stamped, nothing inserted beside them.
    expect(ownRows()).toHaveLength(35);
    expect(ownRows().every((row) => String(row._id).startsWith('seed-') && !row.sourcePack)).toBe(true);
  });

  it('ships in test-fixtures, and is no longer a pack of its own', async () => {
    const ids = (await PackApi.discoverPacks()).map((m) => m.id).sort();
    expect(ids).toContain('test-fixtures');
    expect(ids).not.toContain('newbie-wilds');
  });
});
