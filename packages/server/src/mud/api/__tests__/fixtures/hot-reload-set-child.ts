/**
 * The child process of `hot-reload.set.test.ts` — run by `tsx` with the
 * REAL loader hook registered first, exactly as `preload.js` does, because
 * Vitest runs no loader hook and the re-pointing it tests lives only there.
 *
 * argv[2] is a work directory the parent wrote the fixture tree into
 * (`hot-reload.set.test.ts` § TREE). It prints one JSON line of readings;
 * the parent asserts. ⚠ It lives under `mud/api/` so it may plant the
 * `update` system root `HotReloadApi.reloadSet` is gated to — the frame
 * mutator allowlist admits the Api tier's directory, tests included.
 */

import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

type Mod = Record<string, unknown>;
type Ctor = new () => { who(): string };

register(new URL('../../../../services/loader/loader-hook.js', import.meta.url).href, import.meta.url);

const dir = process.argv[2]!;
const file = (name: string): string => `${dir}/${name}.ts`;
const load = async (name: string): Promise<Mod> => (await import(pathToFileURL(file(name)).href)) as Mod;
const evals = (): Record<string, number> => ({ ...((globalThis as { __evals?: Record<string, number> }).__evals ?? {}) });

const { HotReloadApi } = await import('../../hot-reload');
const { ExecutionContextApi } = await import('../../execution-context');
const { MixinApi } = await import('../../mixin');
const { ModuleApi } = await import('../../module');
const { SecurityPolicies } = await import('../../../lib/security/SecurityPolicies');

const asUpdate = <T>(fn: () => T): T =>
  ExecutionContextApi.runRoot(null, 'system:update', fn, { acting: { system: 'update' } });
const tryIt = async (fn: () => unknown): Promise<string> => {
  try {
    await fn();
    return 'ok';
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
};
const current = (name: string, exportName: string): Ctor =>
  HotReloadApi.getCurrentExport(file(name), exportName) as unknown as Ctor;

// The standing world: every fixture loaded once, at "boot".
const leaf0 = await load('leaf');
const deeper0 = await load('deeper');
const dyn0 = await load('dyn');
const cycB0 = await load('cycB');
const outside0 = await load('outside');
const Leaf0 = leaf0.Leaf as Ctor;
const Outside0 = outside0.Outside as Ctor;
const standing = new Leaf0();
MixinApi.assertComposable(Leaf0 as never);
const boot = {
  leaf: standing.who(),
  deeper: new (deeper0.Deeper as Ctor)().who(),
  dyn: new ((await (dyn0.make as () => Promise<Ctor>)()))().who(),
  cycle: (cycB0.callA as () => string)(),
  outside: new Outside0().who(),
};

// The change: the mixin's v2, which also forbids being composed.
writeFileSync(file('mixin'), readFileSync(file('mixin'), 'utf8').replace("'v1'", "'v2'").replace('/*V2*/', 'static __validateComposition__(c: { name: string }): void { throw new Error(`mixin v2 forbids ${c.name}`); }'));
const set1 = ['mixin', 'leaf', 'deep', 'deeper', 'dyn', 'cycA', 'cycB'].map(file);

const ungated = await tryIt(() => HotReloadApi.reloadSet(set1));
const before = evals();
const report1 = await asUpdate(() => HotReloadApi.reloadSet(set1));
const after = evals();

const Leaf1 = current('leaf', 'Leaf');
const Mid1 = current('deep', 'Mid');
const Deeper1 = current('deeper', 'Deeper');
const leafId = ModuleApi.lookup(Leaf1);
const gen1 = {
  generation: report1.generation,
  reloaded: report1.reloaded.length,
  leaf: new Leaf1().who(),
  deeper: new Deeper1().who(),
  chain: Object.getPrototypeOf(Deeper1) === Mid1 && Object.getPrototypeOf(Mid1) === Leaf1,
  dyn: new ((await (((await import(`${pathToFileURL(file('dyn')).href}?hmr=${report1.generation}`)) as Mod).make as () => Promise<Ctor>)()))().who(),
  cycle: ((await import(`${pathToFileURL(file('cycB')).href}?hmr=${report1.generation}`)) as Mod).callA as () => string,
  outsideKeepsOld: new Outside0().who(),
  standingKeepsOld: standing.who(),
  baseShared: ((await import(`${pathToFileURL(file('leaf')).href}?hmr=${report1.generation}`)) as Mod).baseRef === (await load('base')).Base,
  sharedRegistryWrites: ((await load('base')).registry as Map<string, number>).get('leaf'),
  evalDelta: Object.fromEntries(Object.keys(after).map((k) => [k, after[k]! - (before[k] ?? 0)])),
  isCurrent: asUpdate(() => set1.every((f) => HotReloadApi.isCurrent(f))),
  isCurrentUngated: await tryIt(() => HotReloadApi.isCurrent(set1[0]!)),
  leafModuleId: leafId,
  oldLeafModuleId: ModuleApi.lookup(Leaf0),
  fromModuleAdmitsNew: SecurityPolicies.FromModule(leafId ?? '<none>').allows(Leaf1, null, 'reloadSet'),
  composeNew: await tryIt(() => MixinApi.assertComposable(Leaf1 as never)),
  composeOld: await tryIt(() => MixinApi.assertComposable(Leaf0 as never)),
};
const cycleText = (gen1.cycle as () => string)();

// A throw in the LAST file commits nothing: v3 of the mixin, and a file
// that throws at evaluation when it sees v3.
writeFileSync(file('mixin'), readFileSync(file('mixin'), 'utf8').replace("'v2'", "'v3'"));
const set2 = ['mixin', 'leaf', 'thrower'].map(file);
const failed = await tryIt(() => asUpdate(() => HotReloadApi.reloadSet(set2)));
const gen2 = {
  failed,
  leafStillGen1: current('leaf', 'Leaf') === Leaf1,
  leafStillV2: new (current('leaf', 'Leaf'))().who(),
  mixinNotCurrent: asUpdate(() => HotReloadApi.isCurrent(file('mixin'))),
};

console.log(JSON.stringify({ boot, ungated, gen1: { ...gen1, cycle: cycleText }, gen2 }));
process.exit(0);
