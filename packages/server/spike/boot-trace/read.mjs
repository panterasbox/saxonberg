import { readFileSync } from "node:fs"; const t = JSON.parse(readFileSync(process.argv[2])); const N = Number(process.argv[3] ?? 14);
const union = (a, b) => { let u = 0, hi = a; for (const o of ops) { if (o[0] >= b) break; const s = Math.max(o[0], hi), e = Math.min(o[1], b); if (e > s) { u += e - s; hi = e; } } return u; };
const ops = t.ops.slice().sort((x, y) => x[0] - y[0]); const f = (x) => (x / 1000).toFixed(1).padStart(6);
const line = (name, a, b, act) => console.log(`${f(b - a)}s  busy ${f(act)}s  on db ${f(union(a, b))}s  ops ${String(ops.filter((o) => o[1] > a && o[1] <= b).reduce((s, o) => s + o[5], 0)).padStart(6)}  ${name}`);
const ready = t.logs.find((l) => /HTTP server listening/.test(l[2])); console.log(`ready at ${f(ready[0])}s, busy ${f(ready[1])}s, db ops ${ops.length}`);
const L = (re) => t.logs.find((l) => re.test(l[2])); const E0 = t.entries[0], E1 = t.entries.at(-1);
const marks = [["process + code", [0, 0]], ["connect, indexes", L(/Server - Starting/)], ["pack install", t.phases[0].slice(1)], ["settings, hooks, commands, catalogues", t.phases[1].slice(1)], ["the boot entries", [E0.start, E0.a0]], ["after the entries, to ready", [E1.end, E1.a0 + E1.active]], ["", ready]];
for (let i = 0; i < marks.length - 1; i++) line(marks[i][0], marks[i][1][0], marks[i + 1][1][0], marks[i + 1][1][1] - marks[i][1][1]);
console.log(`\nslowest of ${t.entries.length} entries`); for (const e of t.entries.slice().sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, N)) line(e.path, e.start, e.end, e.active);
const by = new Map(); for (const o of ops) { const k = `${o[2]} ${o[3]} {${o[4]}}`; const r = by.get(k) ?? [0, 0]; r[0] += o[5]; r[1] += o[1] - o[0]; by.set(k, r); }
console.log("\ndb, by kind"); for (const [k, v] of [...by].sort((a, b) => b[1][1] - a[1][1]).slice(0, 14)) console.log(String(v[0]).padStart(7), f(v[1]) + "s", k.slice(0, 110));
