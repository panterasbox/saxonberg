import { readFileSync } from "node:fs"; const t = JSON.parse(readFileSync(process.argv[2])); const E = t.entries.find((e) => /cash-and-carry$/.test(e.path)); const f = (x) => (x / 1000).toFixed(1);
const kids = new Map(); for (const c of t.clones) { c.end ??= t.at; (kids.get(c.parent) ?? kids.set(c.parent, []).get(c.parent)).push(c); }
const size = (c) => 1 + (kids.get(c.id) ?? []).reduce((s, k) => s + size(k), 0);
const inE = t.clones.filter((c) => c.start >= E.start && c.start < E.end); console.log("clones inside it:", inE.length, "of", t.clones.length, "in the boot");
const show = (c, d) => { console.log(`${"  ".repeat(d)}${f(c.start - E.start)}→${f(c.end - E.start)}s (${f(c.end - c.start)}s, ${size(c)} clones) ${c.path}`); if (d < Number(process.argv[3] ?? 5)) for (const k of (kids.get(c.id) ?? []).filter((k) => k.end - k.start > 2500).sort((a, b) => a.start - b.start).slice(0, 14)) show(k, d + 1); };
for (const c of inE.filter((c) => !inE.some((p) => p.id === c.parent)).filter((c) => c.end - c.start > 2500).slice(0, 12)) show(c, 0);
const by = new Map(); for (const c of inE) { const k = c.path.split("/").slice(0, 5).join("/"); by.set(k, (by.get(k) ?? 0) + 1); } console.log([...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${n} ${k}`).join("\n"));
