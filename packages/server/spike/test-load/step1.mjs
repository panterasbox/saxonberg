// Step 1: load the wired game from the pack in a bare node process, every guard on.
const t0 = performance.now();
const { Pack } = await import("./pack-loader.mjs");
const [dir, mode] = process.argv.slice(2);
const root = new URL("../../src/", import.meta.url).pathname;
const pack = new Pack(dir);
if (mode === "record") pack.record = true;
const tOpen = performance.now();
const ENTRIES = ["backend/BootstrapManager","mud/api/execution-context","mud/api/pack","mud/api/material","mud/api/condition","mud/api/biome","mud/api/party","mud/api/containment","mud/api/message","mud/api/document","mud/lib/document/DocumentKind","mud/platform/idea/catalogue/OfficeCatalogue","mud/api/stuff"];
for (const e of ENTRIES) await pack.prepare(`${root}${e}.ts`);
const tExt = performance.now();
for (const e of ENTRIES) await pack.request(`${root}${e}.ts`);
const tRun = performance.now();
const get = async (p) => pack.request(root + p);
const { BootstrapManager } = await get("backend/BootstrapManager.ts");
BootstrapManager.installFrameworkWiring();
const { StuffApi } = await get("mud/api/stuff.ts");
const { ModuleApi } = await get("mud/api/module.ts");
const Thing = (await get("mud/lib/stuff/Thing.ts")).default;
const out = { mode: mode ?? "cached", ...pack.stats, open: Math.round(tOpen - t0), externals: Math.round(tExt - tOpen), ours: Math.round(tRun - tExt), totalMs: Math.round(performance.now() - t0), stamp: ModuleApi.lookup(Thing) };
if (mode === "record") {
  // Everything this load did not reach is compiled without being run, so no module is without a cache.
  const vm = await import("node:vm");
  for (const [f, e] of Object.entries(pack.index)) if (!pack.scripts.has(f)) pack.scripts.set(f, new vm.Script(pack.source(f), { filename: f, columnOffset: -e.c }));
  out.saved = pack.saveCache(false);
}
// The guards, from a file that has no right to pass them.
const { Stuff } = await get("mud/lib/stuff/Stuff.ts");
const refused = {};
for (const [k, f] of Object.entries({
  construct: () => Stuff._beginConstruction(), branch: () => Stuff._registerTopLevelBranch(class X {}),
  bareNew: () => new Thing(),
})) { try { f(); refused[k] = "⚠ ALLOWED"; } catch (e) { refused[k] = String(e.message).slice(0, 70); } }
out.refused = refused;
console.log(JSON.stringify(out));
process.exit(0);
