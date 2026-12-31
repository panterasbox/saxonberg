import { readFileSync } from "node:fs";
const load = (f) => { const m = new Map(), files = new Map(); for (const t of JSON.parse(readFileSync(f)).testResults) { const n = t.name.replace(/.*packages\/server\//, ""); files.set(n, `${t.status} ${t.assertionResults.length}${t.message ? " " + t.message.slice(0, 160) : ""}`); t.assertionResults.forEach((a, i) => m.set(`${n} › ${a.fullName} #${i}`, [a.status, a.failureMessages?.[0]?.slice(0, 400)])); } return [m, files]; };
const [[a, fa], [b, fb]] = process.argv.slice(2, 4).map(load);
let diff = 0; for (const k of new Set([...a.keys(), ...b.keys()])) if (a.get(k)?.[0] !== b.get(k)?.[0]) { if (++diff <= 25) console.log("≠", k, a.get(k)?.[0], "→", b.get(k)?.[0], b.get(k)?.[1] ?? a.get(k)?.[1] ?? ""); }
for (const k of new Set([...fa.keys(), ...fb.keys()])) if (fa.get(k) !== fb.get(k)) console.log("file ≠", k, "|", fa.get(k), "|", fb.get(k));
const c = (m) => { const o = {}; for (const [s] of m.values()) o[s] = (o[s] ?? 0) + 1; return o; };
console.log({ files: [fa.size, fb.size], now: c(a), pack: c(b), differing: diff });
