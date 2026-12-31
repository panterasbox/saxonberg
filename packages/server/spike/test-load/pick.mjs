// The spread: seeded, so it is the same 40 files every time and nobody chose them by result.
import { globSync, readFileSync } from "node:fs";
let seed = 20261231; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const all = globSync("src/**/*.test.ts").sort(); const text = new Map(all.map((f) => [f, readFileSync(f, "utf8")]));
const sec = new Set(all.filter((f) => /escape\/|lib\/security\/__tests__|services\/loader\/|api\/__tests__\/(sandbox|proxy|module|execution-context|security|stuff\.circle|shadow|hot-?reload)/i.test(f)));
if (process.argv[2] === "sec") { console.log([...sec, ...globSync("src/services/loader/__tests__/*.test.js")].join("\n")); process.exit(); }
const out = new Set(all.filter((f) => /\bvi\.mock\(/.test(text.get(f))));
const take = (n, re) => { const c = all.filter((f) => !sec.has(f) && !out.has(f) && re.test(text.get(f))); while (n-- && c.length) out.add(c.splice(Math.floor(rnd() * c.length), 1)[0]); };
take(12, /vi\.spyOn\(\w+Api|vi\.spyOn\(/); take(7, /await import\(/); take(7, /import\.meta\.url/); take(12, /./);
console.log([...out].join("\n"));
