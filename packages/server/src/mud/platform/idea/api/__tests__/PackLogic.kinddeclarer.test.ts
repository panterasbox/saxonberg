/**
 * A kind belongs to the pack that declares it (naming overhaul D-A5): a
 * pack shipping documents of a kind must declare it or depend on its
 * declarer — seen to FAIL, and seen to pass once the dependency is written.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import {
  stubPersist,
  stubClassResolution,
  quietConsole,
  writePack,
  writeDocumentFile,
  cleanupPacks,
  packFile,
  put,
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

/** A pack that declares the `widget` kind. */
function declarer(): string {
  const root = writePack('decl', [], { root: '/decl' });
  put(packFile(root, 'kinds/widget', 'kind'), 'title: Widget\ntraits:\n  shipped: { dir: widgets }\n');
  return root;
}

describe('shipping a kind another pack declares', () => {
  it('⭐ is refused without a dependency on the declarer, naming it', async () => {
    const decl = declarer();
    const user = writePack('user', [], { root: '/user' });
    writeDocumentFile(user, 'widget', 'widgets/a', { size: 1 });
    const [rd, ru] = await PackApi.install([decl, user]);
    expect(rd!.failure).toBeNull();
    expect(ru!.failure?.step).toBe('kind-declarer');
    expect(ru!.failure?.error).toMatch(/'widget'.*'decl'/);
  });

  it('installs once the pack depends on the declarer', async () => {
    const decl = declarer();
    const user = writePack('user', [], { root: '/user', dependsOn: ['decl'] });
    writeDocumentFile(user, 'widget', 'widgets/a', { size: 1 });
    const [, ru] = await PackApi.install([decl, user]);
    expect(ru!.failure).toBeNull();
  });

  it('the declarer ships its own kind freely', async () => {
    const decl = declarer();
    writeDocumentFile(decl, 'widget', 'widgets/b', { size: 2 });
    const [rd] = await PackApi.install([decl]);
    expect(rd!.failure).toBeNull();
  });
});
