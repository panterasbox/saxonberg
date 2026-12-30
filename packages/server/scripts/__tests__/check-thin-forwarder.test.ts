/**
 * check-thin-forwarder — the shapes the lint must FIRE on, driven off
 * a fixture (the shipped-broken-gate clause: a gate proven only by
 * staying green is a gate that may have silently stopped matching;
 * assert it FIRES).
 *
 * The load-bearing addition is the VOID-GUARD shape
 * (`if (!isX) return; p.m(...)`) — the pre-hardening lint missed it,
 * which is how `ThermalLogic.depositHeat` shipped.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { scanSource } from '../check-thin-forwarder';

const FIXTURE = fileURLToPath(
  new URL('../__fixtures__/thin-forwarder-shapes.ts.txt', import.meta.url),
);

function findings(): Map<string, string> {
  const src = readFileSync(FIXTURE, 'utf8');
  const out = new Map<string, string>();
  for (const f of scanSource('fixture/FixtureApi.ts', src)) {
    out.set(`${f.cls}.${f.method}`, f.target);
  }
  return out;
}

describe('check-thin-forwarder fixture shapes', () => {
  it('⭐ FIRES on the void-guard shape (the hardened addition)', () => {
    expect(findings().get('FixtureApi.guardedVoid')).toBe('stuff');
  });

  it('fires on the bare return / bare void / guarded return shapes', () => {
    const f = findings();
    expect(f.get('FixtureApi.bareReturn')).toBe('stuff');
    expect(f.get('FixtureApi.bareVoid')).toBe('stuff');
    expect(f.get('FixtureApi.guardedReturn')).toBe('stuff');
  });

  it('does NOT flag the facade forward, transforms, substantive guards, or non-Api classes', () => {
    const f = findings();
    expect(f.has('FixtureApi.facade')).toBe(false);
    expect(f.has('FixtureApi.transforms')).toBe(false);
    expect(f.has('FixtureApi.substantiveGuard')).toBe(false);
    expect(f.has('FixturePlain.bareReturn')).toBe(false);
  });
});

describe('the ways past it (sweep-2 W11)', () => {
  const target = (method: string, rest = ''): string | null =>
    scanSource('x.ts', `${rest}\nexport class VesselLogic { ${method} }`)[0]?.target ?? null;

  it.each([
    ['an Impl in the same file', 'pour(v: Stuff, l: number) { return pourImpl(v, l); }', 'function pourImpl(vessel: Stuff, litres: number) { return vessel.pour(litres); }'],
    ['an Impl that is an arrow', 'pour(v: Stuff) { return pourImpl(v); }', 'const pourImpl = (vessel: Stuff) => vessel.pour();'],
    ['a guard inside the Impl', 'pour(v: Stuff) { pourImpl(v); }', 'function pourImpl(x: Stuff) { if (!isBulkable(x)) return; x.pour(); }'],
    ['two hops through a method', 'pour(v: Stuff) { return this.inner(v); } private inner(x: Stuff) { return pourImpl(x); }', 'function pourImpl(y: Stuff) { return y.pour(); }'],
    ['a ternary', 'pour(v: Stuff) { return isBulkable(v) ? v.pour() : null; }', ''],
    ['an &&', 'pour(v: Stuff) { return isBulkable(v) && v.pour(); }', ''],
    ['an await', 'async pour(v: Stuff) { return await v.pour(); }', ''],
    ['a rename first', 'pour(v: Stuff) { const vessel = v; return vessel.pour(); }', ''],
  ])('%s is still a forward', (_n, method, rest) => {
    expect(target(method, rest)).toBe('v');
  });

  it('an Impl that does something of its own is not one', () => {
    expect(target('pour(v: Stuff) { return pourImpl(v); }', 'function pourImpl(x: Stuff) { log(x); return x.pour(); }')).toBeNull();
    expect(target('pour(v: Stuff) { return pourImpl(v); }', 'function pourImpl(x: Stuff) { return x.pour(dial(1)); }')).toBeNull();
  });

  it('the inside of an opaque handle is not one: its type is this file\'s alone', () => {
    const cancel = 'cancel(h: Handle) { (h as Inner).cancel(); }';
    expect(target(cancel, 'interface Inner { cancel(): void }')).toBeNull();
    expect(target(cancel, 'export interface Inner { cancel(): void }')).toBe('h');
  });
});
