import { register } from "node:module"; import { AsyncLocalStorage } from "node:async_hooks"; import { performance } from "node:perf_hooks"; import { writeFileSync } from "node:fs"; import { Session } from "node:inspector";
if (process.env.BT_OUT && import.meta.url) {
  const als = new AsyncLocalStorage(); const T0 = performance.now();
  const ops = [], entries = [], clones = [], phases = [], logs = []; let cur = null; let id = 0;
  const elu = () => performance.eventLoopUtilization().active;
  let prof = null;
  globalThis.__bt = {
    phase(n) { if (n === 'install' && process.env.BT_PROF) { prof = new Session(); prof.connect(); prof.post('Profiler.enable'); prof.post('Profiler.setSamplingInterval', { interval: 1000 }); prof.post('Profiler.start'); } phases.push([n, performance.now() - T0, elu()]); },
    entry(path) {
      const now = performance.now() - T0;
      if (cur) { cur.end = now; cur.active = elu() - cur.a0; entries.push(cur); }
      cur = path ? { path, start: now, a0: elu() } : null;
    },
    db(op, coll, keys, t0, n) { ops.push([t0 - T0, performance.now() - T0, op, coll, keys, n, als.getStore()?.id ?? 0]); },
    clone(path, f) { const p = als.getStore(); const c = { id: ++id, path, parent: p?.id ?? 0, start: performance.now() - T0 }; clones.push(c); return als.run(c, async () => { try { return await f(); } finally { c.end = performance.now() - T0; } }); },
  };
  const dump = () => { if (prof) prof.post('Profiler.stop', (e, r) => { if (!e) writeFileSync(process.env.BT_OUT + '.cpuprofile', JSON.stringify(r.profile)); }); writeFileSync(process.env.BT_OUT, JSON.stringify({ origin: performance.timeOrigin + T0, entries, ops, clones, phases, logs, elu: elu(), at: performance.now() - T0 })); };
  for (const k of ["info", "log", "warn", "error"]) { const o = console[k]; console[k] = (...a) => { const l = String(a[0] ?? "").slice(0, 160); logs.push([performance.now() - T0, elu(), l]); o.apply(console, a); if (/HTTP server listening/.test(l)) setTimeout(dump, 1500); }; }
  register("./hook.mjs", import.meta.url);
}
