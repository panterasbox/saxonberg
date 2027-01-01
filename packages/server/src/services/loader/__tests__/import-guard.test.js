/**
 * ⭐ The import guard UNDER THE REAL LOADER HOOK (cms D24, W1b).
 *
 * ⚠ Vitest runs no loader hook (`preload.js` skips registration under
 * it), so nothing in-process can see the guard. This test writes a
 * server-shaped fixture tree, spawns `tsx` on
 * `fixtures/import-guard-child.mjs` — which registers the hook as the
 * server does — and asserts on the one JSON line it prints (the
 * `hot-reload.set.test.ts` shape):
 *
 *   - a guarded file importing `mongodb`, `node:fs` or the server's
 *     internals (`../../../backend/…`) fails to load with ruling 16's
 *     line, naming its own path and the import as written; a dynamic
 *     `import('mongodb')` the same;
 *   - a clean file loads;
 *   - `world/testbed/api/Foo.ts` is guarded (P23); an Api-tier file importing
 *     `node:fs` loads;
 *   - a pack file importing `node:child_process` does not load, and one
 *     importing `@saxonberg/server/mud/…` and `@saxonberg/types` does.
 *
 * The tree sits in the gitignored `fixtures/import-guard-<pid>/`, under
 * the server package so `mongodb` and `@saxonberg/types` resolve from it
 * as from the real tree; `@saxonberg/server` is a link to the package.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SERVER = resolve(here, '..', '..', '..', '..');
const WORK = join(here, 'fixtures', `import-guard-${process.pid}`);

/**
 * The fixture tree, path → source. The loader's stamp reaches every mud
 * file for its tree's `api/module` (`transform.js`), so the fixture tree
 * has a stand-in one.
 */
const TREE = {
  'srv/src/mud/api/module.ts': `export const ModuleApi = { stamp: (): void => undefined };\n`,
  'srv/src/mud/world/testbed/mongo.ts': `import { MongoClient } from 'mongodb';\nexport const x = typeof MongoClient;\n`,
  'srv/src/mud/world/testbed/fs.ts': `import { readFileSync } from 'node:fs';\nexport const x = typeof readFileSync;\n`,
  'srv/src/mud/world/testbed/backend.ts': `import { y } from '../../../backend/Thing';\nexport const x = y;\n`,
  'srv/src/mud/world/testbed/clean.ts': `import { z } from '../../lib/z';\nexport const x = z;\n`,
  'srv/src/mud/world/testbed/dyn.ts': `export const load = async (): Promise<unknown> => import('mongodb');\n`,
  'srv/src/mud/world/testbed/api/Foo.ts': `import { readFileSync } from 'node:fs';\nexport const x = typeof readFileSync;\n`,
  'srv/src/mud/api/fsok.ts': `import { readFileSync } from 'node:fs';\nexport const x = typeof readFileSync;\n`,
  'srv/src/mud/lib/z.ts': `export const z = 1;\n`,
  'srv/src/backend/Thing.ts': `export const y = 2;\n`,
  'packages/content/fx/pack.yaml': `id: fx\nroot: /trade/fx\n`,
  'packages/content/fx/source/idea/bad.ts': `import { exec } from 'node:child_process';\nexport const x = typeof exec;\n`,
  'packages/content/fx/source/idea/good.ts':
    `import { SerialQueue } from '@saxonberg/server/mud/lib/SerialQueue';\nimport * as types from '@saxonberg/types';\n` +
    `export const x = [typeof SerialQueue, typeof types];\n`,
};

const line = (file, spec) =>
  `${file} may not import ${spec}: the game's own code reads the database, and reading around it breaks Access Act 6.1.`;

let readings;

beforeAll(() => {
  for (const [rel, source] of Object.entries(TREE)) {
    mkdirSync(dirname(join(WORK, rel)), { recursive: true });
    writeFileSync(join(WORK, rel), source);
  }
  mkdirSync(join(WORK, 'node_modules', '@saxonberg'), { recursive: true });
  symlinkSync(SERVER, join(WORK, 'node_modules', '@saxonberg', 'server'), 'dir');
  const env = { ...process.env };
  delete env.VITEST;
  delete env.NODE_OPTIONS;
  const run = spawnSync(join(SERVER, 'node_modules', '.bin', 'tsx'), [join(here, 'fixtures', 'import-guard-child.mjs'), WORK], {
    cwd: SERVER,
    env,
    encoding: 'utf8',
    timeout: 120_000,
  });
  const last = run.stdout.split('\n').reverse().find((l) => l.startsWith('{'));
  if (run.status !== 0 || last === undefined) {
    throw new Error(`the child failed (${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
  readings = JSON.parse(last);
}, 150_000);

afterAll(() => {
  rmSync(WORK, { recursive: true, force: true });
});

describe('the import guard — under the real loader hook', () => {
  it('refuses mongodb, a Node built-in and the server\'s internals, naming the file and the import as written', () => {
    expect(readings.mongo).toBe(line('/world/testbed/mongo.ts', 'mongodb'));
    expect(readings.fs).toBe(line('/world/testbed/fs.ts', 'node:fs'));
    expect(readings.backend).toBe(line('/world/testbed/backend.ts', '../../../backend/Thing'));
  });

  it('refuses a dynamic import() the same way', () => {
    expect(readings.dyn).toBe(line('/world/testbed/dyn.ts', 'mongodb'));
  });

  it('loads a clean file', () => {
    expect(readings.clean).toBe('ok');
  });

  it('guards world/testbed/api/Foo.ts (only the top api/ is the Api tier) and loads an Api-tier file importing node:fs', () => {
    expect(readings.nestedApi).toBe(line('/world/testbed/api/Foo.ts', 'node:fs'));
    expect(readings.apiTier).toBe('ok');
  });

  it('refuses a pack file importing node:child_process; loads one importing @saxonberg/server/mud/… and @saxonberg/types', () => {
    expect(readings.packBad).toBe(line('/trade/fx/idea/bad.ts', 'node:child_process'));
    expect(readings.packGood).toBe('ok');
  });
});
