/**
 * The import boundary — ONE rule, read by the runtime guard and the lint
 * (cms D24, rulings 14 and 16).
 *
 * **The rule.** Nothing under `src/mud/` imports from outside `src/mud/`
 * — Node built-ins included — except the **Api tier** (`mud/api/**` and
 * `mud/platform/idea/api/**`), which may import an enumerated set of
 * built-ins and npm packages and reach `backend/`. A capability pack's
 * `source/` is held to the same: it may reach the kernel (`src/mud/**`, by
 * package specifier), any pack's `source/**` and `@saxonberg/types` —
 * nothing else. `__tests__` are exempt everywhere.
 *
 * **Two readers.**
 *
 *   - The **lint** (`scripts/check-mud-imports.ts`) reads the tiers, the
 *     allowlists and the built-in / package classification from here,
 *     over a checkout's source, and keeps its static extras (comment
 *     stripping, `import type`, the pack import profile).
 *   - The **guard** (`loader-hook.js`'s `resolve`) asks
 *     {@link importRefusal} of every import a guarded file makes, by what
 *     the import RESOLVES to — so an alias or a deep relative path cannot
 *     dodge it — and a refusal stops the importing module from loading.
 *     Guarded: the `mudlib` and `pack` tiers, every place author-written
 *     code can be. The Api tier is the game's own code that reads the
 *     database; changing it takes the wizard axis and title over the
 *     platform's folders, and its allowlists stay the lint's check.
 *
 * Why the guard exists: a file a wizard writes on the box through the
 * source tree is live before any lint runs. The lint is an architectural
 * boundary over a checkout; the guard makes it hold at runtime, so
 * reading around a gate means editing the platform's own code — and the
 * law that says not to is Access Act 6.1, which the line cites.
 *
 * **Tiers by path shape**, not by where this file sits: a kernel file is
 * one under a `/src/mud/` directory (its tier read from the path inside
 * it); a pack file one under `/packages/content/<pkg>/source/` (the shape
 * `transform.js` stamps). The guard's fixture tree (a spawned `tsx`, as
 * Vitest runs no loader hook) is a server-shaped tree in the test's own
 * folder, and nothing about the guard can be switched off. ⭐ What an
 * import may LAND on is by where this file sits (cms /finalize): a kernel
 * file reaches its own tree's `src/mud/`, a pack THIS server's, and the
 * types package is this repository's — never a look-alike directory.
 *
 * Plain JS by necessity, like the rest of `services/loader/`: the loader
 * hook runs in a worker `module.register()` loads, which takes JS only.
 * A loader worker cannot read a reason row, so the line lives here
 * (`refusalLine`), and `eval` (ScriptLogic) says the same one.
 */

import { readFileSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBuiltin } from 'node:module';

import { isPackSourcePath } from './transform.js';

/* ------------------------------------------------------------------ */
/* The allowlists                                                      */
/* ------------------------------------------------------------------ */

/** Allowed for every tier, including mudlib: the shared types package. */
export const ALWAYS_ALLOWED = new Set(['@saxonberg/types']);

/**
 * Node built-ins the Api tier may import. Enumerated on purpose — adding
 * one is a deliberate widening of what the mudlib can be given.
 */
export const API_BUILTINS = new Set([
  'async_hooks',
  'child_process',
  'crypto',
  'fs',
  'fs/promises',
  'module',
  'os',
  'path',
  'url',
  'vm',
]);

/**
 * npm packages the Api tier may import. Driver-level packages (mongodb,
 * express, ws, passport) are deliberately absent — those live in
 * `backend/`, behind an Api that wraps them.
 */
export const API_NPM = new Set(['ajv', 'geoip-lite', 'liquidjs', 'nanoid', 'simple-git', 'yaml']);

/**
 * Paths outside `src/mud/` (relative to `src/`) the Api tier may reach.
 * `backend/`, and this rule itself: `eval`'s refusal (ScriptLogic) says
 * the guard's line, so it reads it from here rather than keep a copy.
 */
export const API_OUT_OF_TREE_PREFIXES = ['backend/', 'services/loader/import-rule'];

/* ------------------------------------------------------------------ */
/* Tiers                                                               */
/* ------------------------------------------------------------------ */

/**
 * The tier of a kernel file, by its path relative to `src/mud/`
 * (forward slashes): `test` (`__tests__`), `api` (`api/**`), `objapi`
 * (`platform/idea/api/**`), else `mudlib`. ⚠ Only the TOP `api/` is the
 * Api tier: `world/x/api/Foo.ts` is mudlib (P23).
 *
 * @param {string} rel
 * @returns {'mudlib' | 'api' | 'objapi' | 'test'}
 */
export function tierOf(rel) {
  if (rel.includes('/__tests__/') || rel.startsWith('__tests__/')) return 'test';
  if (rel.startsWith('api/')) return 'api';
  if (rel.startsWith('platform/idea/api/')) return 'objapi';
  return 'mudlib';
}

/**
 * Normalize a specifier to the key the allowlists speak, for a bare
 * (non-relative) specifier: the package or built-in name, `node:`
 * stripped, scoped packages kept whole (`@saxonberg/types`), `fs/promises`
 * kept with its subpath.
 *
 * @param {string} spec
 * @returns {string}
 */
export function bareKey(spec) {
  const bare = spec.startsWith('node:') ? spec.slice(5) : spec;
  if (bare.startsWith('@')) return bare.split('/').slice(0, 2).join('/');
  if (bare.startsWith('fs/')) return bare;
  return bare.split('/')[0];
}

/**
 * May a file of `tier` reach the module `key` names (a bare key, or a
 * path relative to `src/` for an import leaving `src/mud/`)?
 *
 * @param {'mudlib' | 'api' | 'objapi' | 'test' | 'pack'} tier
 * @param {string} key
 * @returns {boolean}
 */
export function allowedKey(tier, key) {
  if (tier === 'test') return true;
  if (ALWAYS_ALLOWED.has(key)) return true;
  if (tier === 'api' || tier === 'objapi') {
    if (API_BUILTINS.has(key)) return true;
    if (API_NPM.has(key)) return true;
    if (API_OUT_OF_TREE_PREFIXES.some((p) => key.startsWith(p))) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* The guard                                                           */
/* ------------------------------------------------------------------ */

const MUD_DIR = '/src/mud/';
const PACK_SRC = /^(.*\/packages\/content\/[^/]+)\/source\/(.*)$/;

/** This rule's own directory (`<server>/src/services/loader`), forward-slashed. */
const LOADER_DIR = dirname(fileURLToPath(import.meta.url)).replace(/\\/g, '/');

/**
 * ⭐ THIS server's kernel tree (`<server>/src/mud`): the one `src/mud/` a
 * pack may reach. Any other directory named `src/mud` — a copy, a fixture,
 * a folder somebody made to look like one — is not the kernel (cms
 * /finalize).
 */
const SERVER_MUD_ROOT = posix.resolve(LOADER_DIR, '..', '..', 'mud');

/**
 * ⭐ This repository's shared types package — its workspace directory
 * (`packages/types/`) and its links in this repository's `node_modules` —
 * and nothing else: not a `packages/types/` or `@saxonberg/types` folder
 * anywhere else on the disk (cms /finalize).
 */
const TYPES_ROOTS = [
  `${posix.resolve(LOADER_DIR, '..', '..', '..', '..', 'types')}/`,
  `${posix.resolve(LOADER_DIR, '..', '..', '..', 'node_modules', '@saxonberg', 'types')}/`,
  `${posix.resolve(LOADER_DIR, '..', '..', '..', '..', '..', 'node_modules', '@saxonberg', 'types')}/`,
];

/**
 * A file URL or path as a forward-slashed path with no query (a reload's
 * `?hmr=G` stripped), or null for anything that is not a file.
 *
 * @param {string} urlOrPath
 * @returns {string | null}
 */
function pathOf(urlOrPath) {
  if (urlOrPath.startsWith('file:')) {
    const q = urlOrPath.search(/[?#]/);
    return fileURLToPath(q >= 0 ? urlOrPath.slice(0, q) : urlOrPath).replace(/\\/g, '/');
  }
  if (urlOrPath.startsWith('/')) return urlOrPath.replace(/\\/g, '/');
  return null;
}

/**
 * Where a file sits, for the guard: a kernel file (`root` its `src/mud/`
 * directory, `rel` the path inside it), a pack file (`root` its pack
 * directory, `rel` inside its `src/`), or neither.
 *
 * @param {string} path
 * @returns {{ kind: 'kernel' | 'pack', root: string, rel: string } | null}
 */
function placeOf(path) {
  if (path.includes('/node_modules/')) return null;
  if (isPackSourcePath(path)) {
    const m = PACK_SRC.exec(path);
    if (m !== null) return { kind: 'pack', root: m[1], rel: m[2] };
  }
  const at = path.indexOf(MUD_DIR);
  if (at < 0) return null;
  return { kind: 'kernel', root: path.slice(0, at + MUD_DIR.length - 1), rel: path.slice(at + MUD_DIR.length) };
}

/** A pack directory's namespace root (`/trade/glass`), from its `pack.yaml`. */
const packRoots = new Map();

/**
 * @param {string} packDir
 * @returns {string | null}
 */
function packRootOf(packDir) {
  if (!packRoots.has(packDir)) {
    let root = null;
    try {
      const m = /^root:\s*['"]?([^'"\s#]+)/m.exec(readFileSync(`${packDir}/pack.yaml`, 'utf8'));
      if (m !== null) root = m[1].replace(/\/+$/, '');
    } catch {
      // @quiet no manifest beside it: the file is named by its path in the repository instead.
      root = null;
    }
    packRoots.set(packDir, root);
  }
  return packRoots.get(packDir);
}

/**
 * The importer as an author names it: a kernel file by its mud-rooted
 * path (`/world/hearthworks/idea/cmd/PeekController.ts`), a pack file
 * under its pack's root (`/trade/glass/idea/Kiln.ts`).
 *
 * @param {{ kind: 'kernel' | 'pack', root: string, rel: string }} place
 * @returns {string}
 */
function authorPathOf(place) {
  if (place.kind === 'kernel') return `/${place.rel}`;
  const root = packRootOf(place.root);
  if (root !== null) return posix.join(root, place.rel);
  const at = place.root.indexOf('/packages/content/');
  return `${place.root.slice(at + 1)}/source/${place.rel}`;
}

/**
 * ⭐ The refusal, word for word (owner, ruling 16; `eval` in the file's
 * place, ruling 17).
 *
 * @param {string} file the importer as an author names it, or `eval`
 * @param {string} specifier the import as written
 * @returns {string}
 */
export function refusalLine(file, specifier) {
  return `${file} may not import ${specifier}: the game's own code reads the database, and reading around it breaks Access Act 6.1.`;
}

/**
 * Is `path` THIS repository's shared types package (`@saxonberg/types`,
 * through this repository's `node_modules` or the workspace's real path)?
 *
 * @param {string} path
 * @returns {boolean}
 */
function isTypesPackage(path) {
  return TYPES_ROOTS.some((root) => path.startsWith(root));
}

/**
 * ⭐ The guard's one decision: may the file at `importerUrl` import
 * `specifier`, which resolved to `resolvedUrl`? `null` when it may (or
 * the importer is not guarded), else the line to refuse it with.
 *
 * A guarded file — a kernel file of the `mudlib` tier, or a pack's
 * source, tests excluded — may resolve to the kernel's own `src/mud/**`,
 * any pack's `source/**` and `@saxonberg/types`. A Node built-in, a file of
 * the server's `src/` outside `mud/` (`backend/`, `services/`, the
 * entry) and any other package — `mongodb` first among them — are
 * refused.
 *
 * @param {string} importerUrl
 * @param {string} specifier
 * @param {string} resolvedUrl
 * @returns {string | null}
 */
export function importRefusal(importerUrl, specifier, resolvedUrl) {
  const importerPath = pathOf(importerUrl);
  if (importerPath === null) return null;
  const importer = placeOf(importerPath);
  if (importer === null) return null;
  if (importer.rel.includes('__tests__/') || importer.rel.startsWith('__tests__/')) return null;
  if (importer.kind === 'kernel' && tierOf(importer.rel) !== 'mudlib') return null;
  const refused = refusalLine(authorPathOf(importer), specifier);
  if (resolvedUrl.startsWith('node:') || isBuiltin(resolvedUrl)) return refused;
  const target = pathOf(resolvedUrl);
  if (target === null) return refused;
  if (isTypesPackage(target)) return null;
  const place = placeOf(target);
  if (place === null) return refused;
  if (place.kind === 'pack') return null;
  // A kernel file: the importer's own kernel tree, never another tree's
  // `src/mud/`; and a pack reaches THIS server's kernel alone (as
  // `@saxonberg/server/mud/…`).
  if (importer.kind === 'kernel' && place.root !== importer.root) return refused;
  if (importer.kind === 'pack' && place.root !== SERVER_MUD_ROOT) return refused;
  return null;
}
