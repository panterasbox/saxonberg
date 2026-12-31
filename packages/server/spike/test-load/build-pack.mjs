// SPIKE (never merges). Builds one file holding every module the server tests
// can load, exactly as vitest's own pipeline emits it (callSecPlugin included).
//   node spike/test-load/build-pack.mjs <outDir>
import { createServer } from "../../../../node_modules/.pnpm/node_modules/vite/dist/node/index.js";
import { ViteNodeServer } from "../../../../node_modules/.pnpm/node_modules/vite-node/dist/server.mjs";
import { globSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const root = resolve(import.meta.dirname, "../..");
const repo = resolve(root, "../..");
const out = resolve(process.argv[2] ?? resolve(root, "spike/test-load/.pack"));
mkdirSync(out, { recursive: true });
const t0 = performance.now();
const server = await createServer({
  root, configFile: resolve(root, "vitest.config.ts"), logLevel: "error",
  mode: "test", server: { middlewareMode: true, hmr: false, watch: null, preTransformRequests: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
await server.pluginContainer.buildStart({});
const node = new ViteNodeServer(server, { deps: { inline: [/\/packages\/(content|types)\//] } });

// Every non-test source file of the kernel and the packs, plus the shared test
// helpers: whatever a test file may import that is not itself a test.
const files = [
  ...globSync("src/**/*.ts", { cwd: root }).map((f) => resolve(root, f)),
  ...globSync("packages/content/*/src/**/*.ts", { cwd: repo }).map((f) => resolve(repo, f)),
].filter((f) => !/\.(test|d)\.ts$/.test(f) && !/node_modules/.test(f));

const IMPORT = /__vite_ssr_(dynamic_)?import__\(\s*("(?:[^"\\]|\\.)*")/g;
const mods = new Map(); // fs path -> { code, map, deps:{spec:[kind,target]} }
const failed = [];
const queue = [...files];
const seen = new Set(queue);
async function one(file) {
  let r;
  try { r = await node.fetchModule(file, "ssr"); } catch (e) { failed.push([file, String(e.message).split("\n")[0]]); return; }
  if (r.externalize) { failed.push([file, "externalized"]); return; }
  let code = r.code ?? "";
  let map = null;
  const m = code.match(/\n\/\/# sourceMappingURL=data:application\/json[^,]*;base64,([A-Za-z0-9+/=]+)\s*$/);
  if (m) { map = Buffer.from(m[1], "base64").toString("utf8"); code = code.slice(0, m.index); }
  code = code.replace(/\n\/\/# sourceMappingSource=vite-node\s*$/, "");
  const deps = {};
  const stat = new Set([...code.matchAll(IMPORT)].filter((x) => !x[1]).map((x) => JSON.parse(x[2])));
  for (const x of code.matchAll(IMPORT)) {
    const spec = JSON.parse(x[2]);
    if (spec in deps) continue;
    if (/^node:/.test(spec) || createRequire(import.meta.url)("node:module").isBuiltin(spec)) { deps[spec] = ["x", spec]; continue; }
    let path = null;
    if (spec.startsWith("/@fs/")) path = spec.slice(4);
    else if (spec.startsWith("/src/")) path = root + spec;
    else if (spec.startsWith("/")) path = spec.startsWith(repo) ? spec : root + spec;
    if (path) path = path.replace(/\?.*$/, "");
    if (path === null) {
      const res = await node.resolveId(spec, file, "ssr");
      path = res?.id ?? null;
    }
    if (path === null) { deps[spec] = ["x", spec]; continue; }
    if (/node_modules/.test(path) || !/\.ts$/.test(path)) {
      const ext = await node.fetchModule(path, "ssr").catch(() => null);
      if (ext?.externalize) { deps[spec] = ["x", ext.externalize]; continue; }
    }
    deps[spec] = ["m", path];
    if (!seen.has(path)) { seen.add(path); queue.push(path); }
  }
  for (const x of code.matchAll(IMPORT)) { const k = JSON.parse(x[2]); if (x[1] && deps[k].length === 2 && !stat.has(k)) deps[k].push(1); }
  mods.set(file, { code, map, deps });
}
while (queue.length) await Promise.all(queue.splice(0, 64).map(one));
const fetched = performance.now() - t0;
await server.close();

// One blob, one index. The code of a module is wrapped EXACTLY as vite-node
// wraps it, so positions and the function's shape are what they are today.
const ARGS = "__vite_ssr_import__,__vite_ssr_dynamic_import__,__vite_ssr_exports__,__vite_ssr_exportAll__,__vite_ssr_import_meta__,require,exports,module,__filename,__dirname";
const index = {}; const chunks = []; let at = 0; const maps = []; let mapAt = 0;
let awaits = 0;
for (const [file, m] of [...mods].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  // Static imports become plain calls so a module body runs without yielding;
  // a module with an await of its own at top level keeps the async form.
  const sync = m.code.replace(/\bawait (__vite_ssr_import__\()/g, "$1");
  let isAsync = false;
  try { new Function(ARGS, `'use strict';{${sync}\n}`); } catch { isAsync = true; awaits += 1; }
  const head = `'use strict';${isAsync ? "async " : ""}(${ARGS})=>{{`;
  const text = `${head}${isAsync ? m.code : sync}\n}}`;
  const buf = Buffer.from(text, "utf8");
  const latin = /^[\x00-\x7f]*$/.test(text);
  index[file] = { a: at, n: buf.length, l: latin ? 1 : 0, y: isAsync ? 1 : 0, c: head.length, d: m.deps, m: [mapAt, m.map ? Buffer.byteLength(m.map) : 0] };
  chunks.push(buf); at += buf.length;
  if (m.map) { const b = Buffer.from(m.map); maps.push(b); mapAt += b.length; }
}
const blob = Buffer.concat(chunks);
const hash = createHash("sha256").update(blob).digest("hex").slice(0, 16);
for (const [name, data] of [["code.bin", blob], ["maps.bin", Buffer.concat(maps)], ["index.json", JSON.stringify({ hash, index })]]) {
  writeFileSync(`${out}/${name}.tmp`, data); renameSync(`${out}/${name}.tmp`, `${out}/${name}`);
}
console.log(JSON.stringify({ modules: mods.size, topLevelAwait: awaits, failed: failed.length, codeMB: +(at / 1e6).toFixed(1), mapsMB: +(mapAt / 1e6).toFixed(1), fetchS: +(fetched / 1000).toFixed(1), totalS: +((performance.now() - t0) / 1000).toFixed(1), hash }));
for (const f of failed.slice(0, 12)) console.log("  ✗", ...f);
process.exit(0);
