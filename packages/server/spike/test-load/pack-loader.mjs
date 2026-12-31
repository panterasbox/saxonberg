// SPIKE (never merges). Loads modules out of the prebuilt pack.
//
// ⭐ IDENTITY. Every module is still its OWN V8 script, compiled under its own
// absolute file name: the same `vm` call vite-node makes today. A guard reads
// `CallSite.getFileName()`, which V8 answers from the script the code was
// compiled in, so no guard, policy or transform knows the pack exists.
import vm from "node:vm";
import { readFileSync, existsSync, writeFileSync, renameSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { pathToFileURL } from "node:url";
import { dirname } from "node:path";

export class Pack {
  constructor(dir) {
    this.dir = dir;
    const { hash, index } = JSON.parse(readFileSync(`${dir}/index.json`, "utf8"));
    this.hash = hash; this.index = index;
    this.code = readFileSync(`${dir}/code.bin`);
    this.cache = null; this.cacheAt = null;
    if (existsSync(`${dir}/cache.json`)) {
      const c = JSON.parse(readFileSync(`${dir}/cache.json`, "utf8"));
      if (c.hash === hash) { this.cacheAt = c.at; this.cache = readFileSync(`${dir}/cache.bin`); }
    }
    this.mods = new Map();      // path -> { exports, state, promise }
    this.externals = new Map(); // target -> namespace
    this.scripts = new Map();   // kept only while recording a code cache
    this.record = false;
    this.stats = { run: 0, rejected: 0, uncached: 0 };
    // Seams the vitest side fills in; standalone defaults here.
    this.importExternal = async (t) => {
      const ns = await import(t.startsWith("/") ? pathToFileURL(t).href : t);
      return ns;
    };
    this.dynamicFallback = async (spec) => {
      let p = String(spec).replace(/\?.*$/, "");
      if (p.startsWith("file://")) p = new URL(p).pathname;
      if (isBuiltin(p)) return import(p);
      if (this.has(p)) return this.request(p);
      return this.importExternal(p);
    };
    this.env = process.env;
    this.onStart = null;
    this.live = () => true;     // is a finished module still the one in use? (a reset may have dropped it)
  }
  has(path) { return path in this.index; }
  source(path) {
    const e = this.index[path];
    return e.l ? this.code.latin1Slice(e.a, e.a + e.n) : this.code.utf8Slice(e.a, e.a + e.n);
  }
  map(path) {
    const [at, n] = this.index[path].m;
    if (n === 0) return null;
    this.maps ??= readFileSync(`${this.dir}/maps.bin`);
    return JSON.parse(this.maps.utf8Slice(at, at + n));
  }
  /** Everything outside the pack that `path`'s closure needs, loaded first (it is async; module bodies are not). */
  async prepare(path) {
    const need = []; const seen = new Set([path]); const stack = [path];
    let anyAsync = false;
    while (stack.length) {
      const p = stack.pop();
      { const had = this.mods.get(p); if (had && this.live(p, had)) continue; }
      const e = this.index[p];
      if (e === undefined) throw new Error(`[pack] ${p} is not in the pack`);
      if (e.y) anyAsync = true;
      for (const [kind, target, dyn] of Object.values(e.d)) {
        if (dyn) continue;
        if (kind === "x") { if (!this.externals.has(target)) { this.externals.set(target, undefined); need.push(target); } }
        else if (!seen.has(target)) { seen.add(target); stack.push(target); }
      }
    }
    await Promise.all(need.map(async (t) => this.externals.set(t, await this.importExternal(t))));
    return anyAsync;
  }
  async request(path) {
    const m = this.mods.get(path);
    if (m && this.live(path, m)) { if (m.promise) await m.promise; if (m.error) throw m.error; return m.exports; }
    await this.prepare(path);
    const out = this.run(path);
    const mm = this.mods.get(path);
    if (mm.promise) await mm.promise;
    return out;
  }
  run(path) {
    const had = this.mods.get(path);
    if (had && this.live(path, had)) { if (had.error) throw had.error; return had.exports; }
    const e = this.index[path];
    const exports = Object.create(null);
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module", enumerable: false, configurable: false });
    const mod = { exports, promise: null, error: null };
    this.mods.set(path, mod);
    this.onStart?.(path, mod);
    const at = this.cacheAt?.[path];
    const cachedData = at ? this.cache.subarray(at[0], at[0] + at[1]) : undefined;
    const script = new vm.Script(this.source(path), { filename: path, columnOffset: -e.c, cachedData });
    this.stats.run += 1;
    if (cachedData === undefined) this.stats.uncached += 1;
    else if (script.cachedDataRejected) this.stats.rejected += 1;
    if (this.record) this.scripts.set(path, script);
    const url = pathToFileURL(path).href;
    const dir = dirname(path);
    const meta = { url, env: this.env, filename: path, dirname: dir };
    const imp = (spec) => {
      const d = e.d[spec];
      return d[0] === "x" ? this.externals.get(d[1]) : this.run(d[1]);
    };
    const dyn = async (spec) => {
      const d = e.d[spec];
      if (d && d[0] === "m") return this.dynamicPack ? this.dynamicPack(d[1], path) : this.request(d[1]);
      return this.dynamicFallback(spec, path);
    };
    const all = (src) => {
      if (src === exports || src === null || typeof src !== "object" || Array.isArray(src) || src instanceof Promise) return;
      for (const key in src) {
        if (key === "default" || key in exports) continue;
        Object.defineProperty(exports, key, { enumerable: true, configurable: true, get: () => src[key] });
      }
    };
    const req = (id) => createRequire(url)(id);
    try {
      const r = script.runInThisContext()(imp, dyn, exports, all, meta, req, undefined, undefined, path, dir);
      if (e.y) mod.promise = r;
    } catch (err) { mod.error = err; throw err; }
    return exports;
  }
  /** Keep the compiled form of what has been compiled so far, functions already run included. */
  saveCache(merge = true) {
    const at = {}; const chunks = []; let pos = 0;
    const add = (p, b) => { at[p] = [pos, b.length]; chunks.push(b); pos += b.length; };
    for (const [p, s] of this.scripts) add(p, s.createCachedData());
    if (merge && this.cacheAt) for (const [p, [a, n]] of Object.entries(this.cacheAt)) if (!(p in at)) add(p, this.cache.subarray(a, a + n));
    writeFileSync(`${this.dir}/cache.bin.tmp`, Buffer.concat(chunks));
    writeFileSync(`${this.dir}/cache.json.tmp`, JSON.stringify({ hash: this.hash, at }));
    renameSync(`${this.dir}/cache.bin.tmp`, `${this.dir}/cache.bin`);
    renameSync(`${this.dir}/cache.json.tmp`, `${this.dir}/cache.json`);
    return { modules: chunks.length, mb: +(pos / 1e6).toFixed(1) };
  }
}
