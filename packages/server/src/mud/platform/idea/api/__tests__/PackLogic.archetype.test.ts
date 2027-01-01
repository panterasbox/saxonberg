/**
 * The `archetype` document kind (libations 1e / content-packs A13–A14):
 * a pack ships `<id>.archetype.yaml`; the installer validates
 * it at read (a malformed floor fails the pack before any write) and
 * stores it flat-keyed by `archetypeId` at `<root>/archetypes/<id>`.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rmSync } from 'fs';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  stubPersist,
  stubClassResolution,
  quietConsole,
  cleanupPacks,
  writePack,
  writeDocumentFile,
  rowsOfKind,
  packFile,
} from './pack-harness';

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  stubClassResolution();
  quietConsole();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

const SMITHY = {
  archetypeId: 'smithy',
  label: 'a smithy',
  industry: 'smithing',
  capabilities: [
    { key: 'heat', needs: { heatK: 1400 }, default: '/trade/smithing/thing/forge' },
    { key: 'striking', needs: { tool: 'anvil' }, default: '/trade/smithing/thing/anvil' },
    { key: 'surface', needs: { surface: true } },
  ],
};

describe('the archetype document kind', () => {
  it('installs, flat-keyed by archetypeId under the pack root', async () => {
    const root = writePack('fx', [], { root: '/trade/fx' });
    writeDocumentFile(root, 'archetype', 'archetypes/smithy', SMITHY);
    const [r] = await PackApi.install([root]);
    expect(r!.failure).toBeNull();
    const rows = rowsOfKind('archetype');
    expect(rows.map((x) => x.path)).toEqual(['/trade/fx/archetypes/smithy']);
    expect((rows[0]!.data as { archetypeId: string }).archetypeId).toBe('smithy');
    expect(rows[0]!.sourcePack).toBe('fx');
  });

  it('a malformed floor fails the pack before any write', async () => {
    const root = writePack('fx', [], { root: '/trade/fx' });
    writeDocumentFile(root, 'archetype', 'archetypes/bad', {
      archetypeId: 'bad',
      industry: 'smithing',
      capabilities: [{ key: 'x', needs: { heatK: 1400, tool: 'anvil' } }],
    });
    const [r] = await PackApi.install([root]);
    expect(r!.failure).not.toBeNull();
    expect(rowsOfKind('archetype')).toEqual([]);
  });

  it('⭐ a second pack shipping an archetype by the same name is refused, naming both packs (paths W4)', async () => {
    const first = writePack('trade-hospitality', [], { root: '/trade/hospitality' });
    writeDocumentFile(first, 'archetype', 'archetypes/taproom', { ...SMITHY, archetypeId: 'taproom', label: 'a taproom' });
    const second = writePack('trade-x', [], { root: '/trade/x' });
    writeDocumentFile(second, 'archetype', 'archetypes/taproom', { ...SMITHY, archetypeId: 'taproom', label: 'a tap house' });
    const [ra, rb] = await PackApi.install([first, second]);
    expect(ra!.failure).toBeNull();
    expect(rb!.failure?.step).toBe('flat-key');
    // The requirements' install-log line, then the two files.
    expect(rb!.failure?.error).toMatch(/^trade-x: archetype "taproom" is already shipped by trade-hospitality — refused\. /);
    expect(rb!.failure?.error).toContain('archetypes/taproom.archetype.yaml');
    expect(rowsOfKind('archetype').map((r) => r.path)).toEqual(['/trade/hospitality/archetypes/taproom']);
  });

  it('⭐ … and against the STORE: a pack synced live is refused by the one already installed', async () => {
    const first = writePack('trade-hospitality', [], { root: '/trade/hospitality' });
    writeDocumentFile(first, 'archetype', 'archetypes/taproom', { ...SMITHY, archetypeId: 'taproom' });
    await PackApi.install([first]);
    const second = writePack('trade-x', [], { root: '/trade/x' });
    writeDocumentFile(second, 'archetype', 'archetypes/taproom', { ...SMITHY, archetypeId: 'taproom' });
    await expect(PackApi.sync('trade-x', second)).rejects.toThrow(
      /trade-x: archetype "taproom" is already shipped by trade-hospitality — refused\./,
    );
    expect(rowsOfKind('archetype').map((r) => r.sourcePack)).toEqual(['trade-hospitality']);
  });

  it('a vanished file deletes its row (onVanish: delete)', async () => {
    const root = writePack('fx', [], { root: '/trade/fx' });
    writeDocumentFile(root, 'archetype', 'archetypes/smithy', SMITHY);
    await PackApi.install([root]);
    expect(rowsOfKind('archetype').length).toBe(1);
    rmSync(packFile(root, 'archetypes/smithy', 'archetype'));
    const [r] = await PackApi.install([root]);
    expect(r!.deleted).toEqual(['/archetypes/smithy']);
    expect(rowsOfKind('archetype').length).toBe(0);
  });
});
