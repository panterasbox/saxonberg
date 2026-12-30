/**
 * `lint:turns` seen to FAIL: a private queue, however it is named or
 * written, and a list that no longer says what is there. What it is known not
 * to see is asserted too, so the day it does, this says so.
 */
import { describe, expect, it } from "vitest";
import { judgeTurns, scanFile, subclassesIn } from "../check-turns";

const names = (text: string, subclasses: string[] = []): string[] =>
  scanFile("x.ts", text, new Set(subclasses)).map((s) => `${s.shape} ${s.name}`);

describe("check-turns — a queue made", () => {
  it("sees a SerialQueue as a module const, a field, a static and a map's value", () => {
    expect(names(`import { SerialQueue } from '../SerialQueue'; const turns = new SerialQueue();`)).toEqual(["queue turns"]);
    expect(names(`class A { private turns = new SerialQueue(); static #lines = new SerialQueue(); }`)).toEqual(["queue turns", "queue lines"]);
    expect(names(`const byHouse = new Map(); byHouse.set(k, new SerialQueue());`)).toHaveLength(1);
  });

  it("sees it under another name: an alias, a rebinding, a namespace, a dynamic import, a subclass here or elsewhere", () => {
    expect(names(`import { SerialQueue as Line } from '../SerialQueue'; const q = new Line();`)).toEqual(["queue q"]);
    expect(names(`import { SerialQueue } from '../SerialQueue'; const Line = SerialQueue; const q = new Line();`)).toEqual(["queue q"]);
    expect(names(`import * as sq from '../SerialQueue'; const q = new sq.SerialQueue();`)).toEqual(["queue q"]);
    expect(names(`const { SerialQueue: L } = await import('../SerialQueue'); const q = new L();`)).toEqual(["queue q"]);
    expect(names(`import { SerialQueue } from '../SerialQueue'; class Mine extends SerialQueue {} const q = new Mine();`)).toEqual(["queue q"]);
    expect(subclassesIn(`import { SerialQueue } from '../SerialQueue'; export class Mine extends SerialQueue {}`)).toEqual(["Mine"]);
    expect(names(`import { Mine } from './Mine'; const q = new Mine();`, ["Mine"])).toEqual(["queue q"]);
  });
});

describe("check-turns — a chain by hand", () => {
  it("sees a map of promises, however many locals it goes through", () => {
    expect(
      names(`const m = new Map(); function run(k, f) { const prev = m.get(k) ?? Promise.resolve(); const mine = prev.then(f, f); const end = mine.then(() => undefined); m.set(k, end); return mine; }`),
    ).toEqual(["chain m"]);
    expect(names(`class A { private t = new Map(); run(k, f) { const b = this.t.get(k); const r = b === undefined ? f() : b.then(f, f); this.t.set(k, r); } }`)).toEqual(["chain t"]);
  });

  it("sees a field, a module let, and a slot of another object", () => {
    expect(names(`let q = Promise.resolve(); export function run(f) { q = q.then(f, f); return q; }`)).toEqual(["chain q"]);
    expect(names(`class A { #tail = Promise.resolve(); run(f) { return (this.#tail = this.#tail.then(f)); } }`)).toEqual(["chain tail"]);
    expect(names(`function run(floor, step) { const mine = floor.turn.then(step, step); floor.turn = mine.catch(() => undefined); }`)).toEqual(["chain turn"]);
  });

  it("sees the wait written as an async function, handed to a helper, or released by hand", () => {
    expect(names(`class A { t = Promise.resolve(); run(f) { const prior = this.t; this.t = (async () => { await prior; await f(); })(); } }`)).toEqual(["chain t"]);
    expect(names(`function after(p, f) { return p.then(f, f); } class A { t = Promise.resolve(); run(f) { this.t = after(this.t, f); } }`)).toEqual(["chain t"]);
    expect(
      names(`class A { t = Promise.resolve(); async run(f) { const prior = this.t; let done; this.t = new Promise((r) => (done = r)); await prior; try { return await f(); } finally { done(); } } }`),
    ).toEqual(["chain t"]);
  });

  it("leaves alone a load two readers share, a value worked out, and a promise that waits on nothing kept", () => {
    expect(names(`class A { loading = null; load() { this.loading ??= this.read().finally(() => (this.loading = null)); return this.loading; } }`)).toEqual([]);
    expect(names(`class A { p = null; async get() { if (this.p) return await this.p; this.p = new Promise((r) => r(1)); return this.p; } }`)).toEqual([]);
    expect(names(`async function f(row) { let at = row; at = await next(at); return at; }`)).toEqual([]);
    expect(names(`const cache = new Map(); async function g(k) { cache.set(k, read(k).then((v) => v)); }`)).toEqual([]);
  });

  it("⚠ does not see a flag with a list of waiting work (written down in docs/lint-family.md)", () => {
    expect(names(`class A { busy = false; waiting = []; async run(f) { this.waiting.push(f); if (this.busy) return; this.busy = true; while (this.waiting.length) await this.waiting.shift()(); this.busy = false; } }`)).toEqual([]);
  });
});

describe("check-turns — the closed list", () => {
  const site = { file: "a.ts", line: 1, name: "turns", shape: "queue" as const };
  it("refuses a site nobody listed, and a line whose site is gone", () => {
    expect(judgeTurns([site], {}).added).toEqual([site]);
    expect(judgeTurns([site], { "a.ts#turns": "why" })).toEqual({ added: [], gone: [] });
    expect(judgeTurns([], { "a.ts#turns": "why" }).gone).toEqual(["a.ts#turns"]);
  });
});
