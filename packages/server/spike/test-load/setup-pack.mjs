// SPIKE (never merges). Points vitest's own module runner at the prebuilt pack.
// Whatever the pack does not hold (the test file itself, a fixture written to a
// tmp dir, a `?hmr=` copy, a file with a mocked module) goes the ordinary way.
import { pathToFileURL } from "node:url";
import { isBuiltin } from "node:module";
import { createImportMetaEnvProxy } from "../../../../node_modules/.pnpm/node_modules/vite-node/dist/utils.mjs";
import { Pack } from "./pack-loader.mjs";

const executor = globalThis.__vitest_mocker__.executor;
if (process.env.SPIKE_PACK && !executor.__pack) {
  const pack = (executor.__pack = new Pack(process.env.SPIKE_PACK));
  const cache = executor.moduleCache;
  const mocker = executor.mocker;
  const mocking = () => mocker.constructor.pendingIds.length > 0 ||
    [...mocker.registries.values()].some((r) => (r.registry?.size ?? r.registryByUrl?.size ?? 0) > 0);
  pack.env = createImportMetaEnvProxy();
  pack.live = (path, m) => cache.getByModuleId(path).exports === m.exports;
  pack.onStart = (path, m) => {
    const mod = cache.getByModuleId(path);
    mod.exports = m.exports; mod.evaluated = true; mod.code = "";
    Object.defineProperty(mod, "promise", { configurable: true, enumerable: true, writable: true, value: Promise.resolve(m.exports) });
    let map; Object.defineProperty(mod, "map", { configurable: true, get: () => (map ??= pack.map(path)) });
  };
  pack.importExternal = async (t) => {
    const mod = cache.getByModuleId(cache.normalizePath(t));
    if (mod.exports) return mod.exports;
    mod.promise ??= executor.interopedImport(isBuiltin(t) || !t.startsWith("/") ? t : pathToFileURL(t).href).then((e) => (mod.exports = e));
    return mod.promise;
  };
  pack.dynamicPack = (path, importer) => executor.dependencyRequest(path, path, [importer]);
  pack.dynamicFallback = async (spec, importer) => {
    const [id, url] = await executor.resolveUrl(String(spec), importer);
    return executor.dependencyRequest(id, url, [importer]);
  };
  const direct = executor.directRequest.bind(executor);
  executor.directRequest = async (id, fsPath, callstack) => {
    if (pack.has(fsPath) && !mocking()) {
      const had = cache.getByModuleId(fsPath);
      if (had.exports === undefined) return pack.request(fsPath);
    }
    return direct(id, fsPath, callstack);
  };
  if (process.env.SPIKE_STATS) process.on("exit", () => process.stderr.write(`PACK ${JSON.stringify(pack.stats)}\n`));
}
