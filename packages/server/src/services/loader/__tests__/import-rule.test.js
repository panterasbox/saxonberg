/**
 * ⭐ The import boundary is ONE rule with two readers (cms D24): the
 * runtime guard (`importRefusal`, by what an import RESOLVED to) and the
 * lint (`check-mud-imports.ts`, by the specifier as written in a
 * checkout). One table of cases feeds both — a case the guard refuses
 * and the lint passes, or the reverse, fails here.
 *
 * Only what both readers decide is in the table. Each keeps something
 * the other cannot see, by design: the Api tier's allowlists and the pack
 * import profile (declared pack dependencies, exported subpaths, a
 * relative escape) are the lint's; the guard does not guard the Api tier
 * (it is the game's own code that reads the database).
 *
 * A `.js` test for the loader subsystem's reason (see
 * `relative-gate.test.js`). The guard UNDER THE REAL HOOK — a spawned
 * `tsx` on a fixture tree — is `import-guard.test.js`.
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { importRefusal, refusalLine } from '../import-rule.js';
import { sourceFile } from '../../../../scripts/pack-roots';
import { kernelImportFinding, packImportRefusal } from '../../../../scripts/check-mud-imports';

const here = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(here, '..', '..', '..', '..');
const SRC = join(SERVER, 'src');
const MUD = join(SRC, 'mud');
const REPO = resolve(SERVER, '..', '..');
/** The glass pack's code, as `/trade/glass/` is laid out on disk. */
const GLASS = resolve(dirname(sourceFile('/trade/glass/lib/HotWork')), '..');
const MONGO = join(REPO, 'node_modules', '.pnpm', 'mongodb@6', 'node_modules', 'mongodb', 'lib', 'index.js');
const YAML = join(REPO, 'node_modules', '.pnpm', 'yaml@2', 'node_modules', 'yaml', 'dist', 'index.js');
const TYPES = join(REPO, 'packages', 'types', 'dist', 'index.js');
const serverExports = JSON.parse(readFileSync(join(SERVER, 'package.json'), 'utf8')).exports;

/**
 * `[importer, specifier, resolved, allowed]`. An importer is a kernel path
 * inside `src/mud/` or `pack:<path inside trade-glass's source/>`; resolved
 * is an absolute path or a `node:` URL.
 */
const TABLE = [
  ['lib/x/Foo.ts', 'mongodb', MONGO, false],
  ['lib/x/Foo.ts', 'node:fs', 'node:fs', false],
  ['lib/x/Foo.ts', 'fs', 'node:fs', false],
  ['lib/x/Foo.ts', 'node:child_process', 'node:child_process', false],
  ['lib/x/Foo.ts', 'yaml', YAML, false],
  ['lib/x/Foo.ts', '../../../backend/PersistenceManager', join(SRC, 'backend', 'PersistenceManager.ts'), false],
  ['lib/x/Foo.ts', '../../../services/Server', join(SRC, 'services', 'Server.ts'), false],
  ['lib/x/Foo.ts', '../stuff/Thing', join(MUD, 'lib', 'stuff', 'Thing.ts'), true],
  ['lib/x/Foo.ts', '@saxonberg/types', TYPES, true],
  ['world/testbed/idea/cmd/PeekController.ts', 'mongodb', MONGO, false],
  ['world/testbed/idea/cmd/PeekController.ts', '../../../../lib/stuff/Thing', join(MUD, 'lib', 'stuff', 'Thing.ts'), true],
  // P23: only the TOP api/ is the Api tier.
  ['world/testbed/api/Foo.ts', 'node:fs', 'node:fs', false],
  ['world/testbed/api/Foo.ts', 'fs', 'node:fs', false],
  ['api/foo.ts', 'node:fs', 'node:fs', true],
  ['platform/idea/api/FooLogic.ts', 'crypto', 'node:crypto', true],
  ['platform/idea/api/FooLogic.ts', '../../../../backend/PersistenceManager', join(SRC, 'backend', 'PersistenceManager.ts'), true],
  ['lib/x/__tests__/Foo.test.ts', 'mongodb', MONGO, true],
  ['pack:idea/Kiln.ts', 'node:child_process', 'node:child_process', false],
  ['pack:idea/Kiln.ts', 'fs', 'node:fs', false],
  ['pack:idea/Kiln.ts', 'mongodb', MONGO, false],
  ['pack:idea/Kiln.ts', '@saxonberg/server/mud/lib/stuff/Thing', join(MUD, 'lib', 'stuff', 'Thing.ts'), true],
  ['pack:idea/Kiln.ts', '@saxonberg/types', TYPES, true],
  ['pack:idea/Kiln.ts', '../lib/Glass', join(GLASS, 'lib', 'Glass.ts'), true],
  ['pack:idea/__tests__/Kiln.test.ts', 'node:fs', 'node:fs', true],
  // ⭐ cms /finalize: a pack reaches THIS server's kernel only, and the
  // types package is this repository's — never a look-alike directory.
  ['pack:idea/Kiln.ts', '/tmp/elsewhere/src/mud/lib/Peek', '/tmp/elsewhere/src/mud/lib/Peek.ts', false],
  ['pack:idea/Kiln.ts', '../../../../../../elsewhere/src/mud/lib/Peek', '/tmp/elsewhere/src/mud/lib/Peek.ts', false],
  ['pack:idea/Kiln.ts', '/tmp/elsewhere/packages/types/dist/index.js', '/tmp/elsewhere/packages/types/dist/index.js', false],
  ['pack:idea/Kiln.ts', '/tmp/elsewhere/node_modules/@saxonberg/types/index.js', '/tmp/elsewhere/node_modules/@saxonberg/types/index.js', false],
  ['lib/x/Foo.ts', '/tmp/elsewhere/packages/types/dist/index.js', '/tmp/elsewhere/packages/types/dist/index.js', false],
];

function importerAbs(importer) {
  return importer.startsWith('pack:') ? join(GLASS, importer.slice(5)) : join(MUD, importer);
}

function resolvedUrl(resolved) {
  return resolved.startsWith('node:') ? resolved : pathToFileURL(resolved).href;
}

/** The lint's decision: true when it passes the import. */
function lintAllows(importer, spec) {
  const abs = importerAbs(importer);
  if (importer.startsWith('pack:')) {
    if (importer.includes('/__tests__/')) return true;
    const ctx = { pack: { id: 'trade-glass', srcDir: GLASS }, dependsOn: [], serverExports };
    return packImportRefusal(abs, spec, ctx) === null;
  }
  return kernelImportFinding(abs, importer, spec) === null;
}

/** The guard's decision: true when it lets the import load. */
function guardAllows(importer, spec, resolved) {
  return importRefusal(pathToFileURL(importerAbs(importer)).href, spec, resolvedUrl(resolved)) === null;
}

describe('the import boundary — one table, two readers (cms D24)', () => {
  it.each(TABLE)('%s imports %s → allowed: %s', (importer, spec, resolved, allowed) => {
    expect(lintAllows(importer, spec)).toBe(allowed);
    expect(guardAllows(importer, spec, resolved)).toBe(allowed);
  });
});

describe('the guard\'s line (ruling 16)', () => {
  it('names the importer by its mud-rooted path and the import as written', () => {
    const at = pathToFileURL(join(MUD, 'world', 'testbed', 'idea', 'cmd', 'PeekController.ts')).href;
    expect(importRefusal(at, 'mongodb', pathToFileURL(MONGO).href)).toBe(
      '/world/testbed/idea/cmd/PeekController.ts may not import mongodb: the game\'s own code reads the database, and reading around it breaks Access Act 6.1.',
    );
    expect(importRefusal(at, '../../../../../backend/PersistenceManager', pathToFileURL(join(SRC, 'backend', 'PersistenceManager.ts')).href)).toBe(
      refusalLine('/world/testbed/idea/cmd/PeekController.ts', '../../../../../backend/PersistenceManager'),
    );
  });

  it('names a pack file under its pack\'s root', () => {
    const at = pathToFileURL(join(GLASS, 'idea', 'Kiln.ts')).href;
    expect(importRefusal(at, 'node:fs', 'node:fs')).toBe(
      '/trade/glass/idea/Kiln.ts may not import node:fs: the game\'s own code reads the database, and reading around it breaks Access Act 6.1.',
    );
  });

  it('judges what an import RESOLVED to, and strips a reload\'s query', () => {
    const at = `${pathToFileURL(join(MUD, 'lib', 'x', 'Foo.ts')).href}?hmr=3`;
    // An innocent-looking specifier that lands on the server's internals.
    expect(importRefusal(at, '#internal', pathToFileURL(join(SRC, 'backend', 'Backend.ts')).href)).not.toBeNull();
    expect(importRefusal(at, '../y/Bar', `${pathToFileURL(join(MUD, 'lib', 'y', 'Bar.ts')).href}?hmr=3`)).toBeNull();
  });

  it('guards nothing outside the two trees', () => {
    const backend = pathToFileURL(join(SRC, 'backend', 'Backend.ts')).href;
    expect(importRefusal(backend, 'mongodb', pathToFileURL(MONGO).href)).toBeNull();
    const dep = pathToFileURL(join(REPO, 'node_modules', 'yaml', 'dist', 'index.js')).href;
    expect(importRefusal(dep, 'node:fs', 'node:fs')).toBeNull();
  });
});
