// Runs after tsx: adds clock marks to three files IN MEMORY. Nothing on disk changes.
const must = (s, a, b, f) => { if (!(a instanceof RegExp ? a.test(s) : s.includes(a))) throw new Error(`boot trace: no match in ${f}: ${a}`); return s.replace(a, b); };
export async function load(url, ctx, next) {
  const r = await next(url, ctx);
  const f = url.split("?")[0];
  if (process.env.BT_OUTER && f.endsWith('/src/preload.js')) { const src = typeof r.source === 'string' ? r.source : Buffer.from(r.source).toString('utf8'); return { ...r, source: must(src, /register\(['"]\.\/services\/loader\/loader-hook\.js['"],\s*import\.meta\.url\);/, "$& register('file://" + process.env.BT_OUTER + "', { data: { out: process.env.BT_OUT + '.mods' } });", f) }; }
  if (!/\/src\/(backend\/(BootstrapManager|PersistenceManager|AppBootstrap)|mud\/api\/stuff)\.ts$/.test(f)) return r;
  let s = typeof r.source === "string" ? r.source : Buffer.from(r.source).toString("utf8");
  if (f.endsWith("BootstrapManager.ts")) {
    s = must(s, /const path\s*=\s*entry\.templatePath;(?=\s*let clone)/, "const path = entry.templatePath; globalThis.__bt.entry(path);", f);
    s = must(s, /console\.info\(\s*`BootstrapManager: bootstrapped/, "globalThis.__bt.entry(null); $&", f);
  } else if (f.endsWith("PersistenceManager.ts")) {
    s = must(s, /const ms\s*=\s*performance\.now\(\)\s*-\s*t0;(?=[\s\S]{0,40}_otot)/, "$& globalThis.__bt.db(op, coll, keys, t0, n);", f);
  } else if (f.endsWith("AppBootstrap.ts")) {
    s = must(s, /const packResults\s*=\s*await PackApi\.install\(\);/, "globalThis.__bt.phase('install'); $& globalThis.__bt.phase('after-install');", f);
  } else {
    s = must(s, /static async\s*#cloneInner\(/, "static async #cloneInner(...a) { return globalThis.__bt.clone(a[0], () => this.#cloneInnerT(...a)); }\n  static async #cloneInnerT(", f);
  }
  return { ...r, source: s };
}
