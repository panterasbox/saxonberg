/**
 * The child process of `import-guard.test.js` — run by `tsx` with the
 * REAL loader hook registered first, exactly as `preload.js` does,
 * because Vitest runs no loader hook and the guard lives only there.
 *
 * argv[2] is the fixture tree the parent wrote. Each named file is
 * imported once; the child prints one JSON line — `name → 'ok'` or the
 * error's message — and the parent asserts.
 */

import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register(new URL('../../loader-hook.js', import.meta.url).href, import.meta.url);

const dir = process.argv[2];
const files = {
  mongo: 'srv/src/mud/world/testbed/mongo.ts',
  fs: 'srv/src/mud/world/testbed/fs.ts',
  backend: 'srv/src/mud/world/testbed/backend.ts',
  clean: 'srv/src/mud/world/testbed/clean.ts',
  dyn: 'srv/src/mud/world/testbed/dyn.ts',
  nestedApi: 'srv/src/mud/world/testbed/api/Foo.ts',
  apiTier: 'srv/src/mud/api/fsok.ts',
  packBad: 'packages/content/fx/source/idea/bad.ts',
  packGood: 'packages/content/fx/source/idea/good.ts',
};

const out = {};
for (const [name, rel] of Object.entries(files)) {
  try {
    const mod = await import(pathToFileURL(`${dir}/${rel}`).href);
    if (typeof mod.load === 'function') await mod.load();
    out[name] = 'ok';
  } catch (err) {
    out[name] = err instanceof Error ? err.message : String(err);
  }
}
console.log(JSON.stringify(out));
