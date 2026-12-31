// The outermost loader hook: when each code file was asked for and when it was ready.
import { writeFileSync } from "node:fs"; const L = []; let out = null;
export function initialize(d) { out = d.out; setInterval(() => writeFileSync(out, JSON.stringify(L)), 1000).unref(); }
export async function resolve(s, c, next) { const t = performance.timeOrigin + performance.now(); const r = await next(s, c); L.push(["r", t, performance.timeOrigin + performance.now(), r.url]); return r; }
export async function load(u, c, next) { const t = performance.timeOrigin + performance.now(); const r = await next(u, c); L.push(["l", t, performance.timeOrigin + performance.now(), u]); return r; }
