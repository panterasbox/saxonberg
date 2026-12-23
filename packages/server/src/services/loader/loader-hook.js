/**
 * Node `module.register` loader hook for the tsx dev + production paths.
 *
 * Runs in a worker thread under Node's customisation hooks API. tsx
 * also installs a loader (for TS → JS compilation); ours chains via
 * `nextLoad`. Order: our hook runs LAST in the chain so we see the
 * already-compiled JS source. We append the call-security stamp at
 * the bottom and return the modified source.
 *
 * Bootstrap sequence in `index.ts`:
 *
 *     import { register } from 'node:module';
 *     register('./services/loader/loader-hook.js', import.meta.url);
 *     // ...all subsequent game-code imports happen here.
 *
 * It also RESOLVES: `resolve` below re-points an import inside a
 * dependent reload's set at that set's fresh copy
 * (`HotReloadApi.reloadSet`), and ⭐ GUARDS: an import a guarded file
 * (author-writable game code) makes of Node's built-ins, the server's
 * internals or any package but `@saxonberg/types` is refused —
 * `import-rule.js`, the one rule the lint reads too (cms D24).
 *
 * Plain JS by necessity: `module.register()` only accepts a JS module
 * URL — the registration URL is loaded BEFORE the loader chain it's
 * extending is fully active, so tsx can't transpile a TS hook for us.
 *
 * The hook intercepts every `.ts` / `.js` file under `mud/`,
 * appending the same `__callSecModuleApi.stamp(...)` snippet the
 * Vite plugin appends in tests. Files outside the mud tree pass
 * through unchanged.
 */

import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { transformSource, shouldTransform } from './transform.js';
import { importRefusal } from './import-rule.js';

/**
 * The directory `HotReloadApi.reloadSet` writes a generation's list to:
 * `<tmpdir>/saxonberg-hmr-<pid>/<G>.json`. The hook runs in a worker
 * thread of the same process, so `process.pid` names the same directory.
 */
const HMR_DIR = join(tmpdir(), `saxonberg-hmr-${process.pid}`);

/** A generation's file URLs (no query), read once and cached. */
const generations = new Map();

/** The query a reload stamps on a module URL: `?hmr=<G>`. */
const HMR_QUERY = /[?&]hmr=(\d+)/;

/**
 * Generation `g`'s set, as plain file URLs. A generation with no list —
 * the single-file `HotReloadApi.reload`, which shares the counter — is the
 * empty set, so its imports resolve exactly as before.
 *
 * @param {string} g
 * @returns {Set<string>}
 */
function generationSet(g) {
  let set = generations.get(g);
  if (set === undefined) {
    try {
      set = new Set(JSON.parse(readFileSync(join(HMR_DIR, `${g}.json`), 'utf8')));
    } catch {
      // @quiet no list: the single-file reload's generation, which re-points nothing.
      set = new Set();
    }
    generations.set(g, set);
  }
  return set;
}

/**
 * ⭐ Re-point an import inside a reload set. Returns
 * `nextResolve`'s answer UNTOUCHED unless the importer's URL carries
 * `?hmr=G` and the resolved file is in generation `G`'s list — then the
 * answer gains `?hmr=G`, so the import lands on the generation's fresh
 * copy (evaluated once: the module cache keys on the URL). An import that
 * leaves the set lands on the standing module, so shared state stays
 * shared. Every module load in the process passes through here, so the
 * common path is one regex test on the parent URL.
 *
 * Registered after `tsx`'s hooks, so it runs first and `nextResolve` is
 * `tsx`'s (TS extension resolution included).
 *
 * @param {string} specifier
 * @param {{ parentURL?: string }} context
 * @param {(specifier: string, context: object) => Promise<{ url: string }>} nextResolve
 * @returns {Promise<{ url: string }>}
 */
export async function resolve(specifier, context, nextResolve) {
  const resolved = await nextResolve(specifier, context);
  const parent = context.parentURL;
  if (parent === undefined) return resolved;
  // ⭐ The import guard (cms D24): judged by what the import resolved to,
  // so an alias or a deep relative path cannot dodge it. A refusal fails
  // the importing module's load — a boot, a reload, a clone's class.
  const refused = importRefusal(parent, specifier, resolved.url);
  if (refused !== null) throw new Error(refused);
  const m = HMR_QUERY.exec(parent);
  if (m === null) return resolved;
  const g = m[1];
  const q = resolved.url.indexOf('?');
  const base = q >= 0 ? resolved.url.slice(0, q) : resolved.url;
  if (!generationSet(g).has(base)) return resolved;
  return { ...resolved, url: `${base}?hmr=${g}` };
}

/**
 * Node calls this after our hook is registered. Chain through to the
 * upstream loader (e.g. tsx) so TS gets compiled, then post-process
 * the resulting source with our transform.
 *
 * @param {string} url
 * @param {object} context
 * @param {(url: string, context: object) => Promise<{source?: string | ArrayBuffer | Uint8Array, format: string, shortCircuit?: boolean}>} nextLoad
 * @returns {Promise<{source?: string | ArrayBuffer | Uint8Array, format: string, shortCircuit?: boolean}>}
 */
export async function load(url, context, nextLoad) {
  const upstream = await nextLoad(url, context);
  if (!shouldTransform(url)) return upstream;

  // Source might be undefined (Node sometimes defers source loading).
  const raw = upstream.source;
  if (raw === undefined || raw === null) return upstream;

  const sourceStr =
    typeof raw === 'string'
      ? raw
      : new TextDecoder('utf-8').decode(raw);

  const transformed = transformSource(sourceStr, url);
  if (transformed === sourceStr) return upstream;

  return {
    ...upstream,
    source: transformed,
  };
}
