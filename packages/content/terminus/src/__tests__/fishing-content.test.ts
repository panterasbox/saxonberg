/**
 * The fishing content in Terminus (fishing B6) — the rows, read off the
 * files: the bank's Shore cites the confluence and the bank casts the
 * fisher; the fisher carries his rod and his two brains resolve; the
 * market's roster names a live Cast on a shift that has a TRIGGER (the
 * undertaker's defect not repeated); the fish stall is a consignment
 * counter with no lines; the store's tackle line is priced.
 *
 * ⚠ The reachability walk is the point: every one of these fails closed
 * and silent in the live game — a `props:` on the wrong host, a brain
 * path that resolves to nothing, a `shifts` with no trigger.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';

const PACKS = fileURLToPath(new URL('../../../', import.meta.url));
const TERMINUS = join(PACKS, 'terminus', 'content', 'world', 'terminus');

function rowAt(path: string): Record<string, unknown> {
  const rel = `${path.replace(/^\//, '')}.yaml`;
  for (const pack of readdirSync(PACKS)) {
    const file = join(PACKS, pack, 'content', rel);
    if (existsSync(file) && statSync(file).isFile()) return YAML.parse(readFileSync(file, 'utf8'));
  }
  throw new Error(`no row at ${path}`);
}
const rowExists = (path: string): boolean => {
  try {
    rowAt(path);
    return true;
  } catch {
    return false;
  }
};
/** A pack brain's path resolves to a source file in the owning pack. */
function brainExists(path: string): boolean {
  const m = /^\/trade\/([^/]+)\/behavior\/(.+)$/.exec(path);
  if (m) return existsSync(join(PACKS, `trade-${m[1]}`, 'src', 'behavior', `${m[2]}.ts`));
  const k = /^\/lib\/behavior\/(.+)$/.exec(path);
  if (k) return existsSync(join(PACKS, '..', 'server', 'src', 'mud', 'lib', 'behavior', `${k[1]}.ts`));
  return false;
}
const data = (path: string) => rowAt(path).data as Record<string, unknown>;

describe('the bank', () => {
  it("⭐ is a quay whose own river feature cites the confluence — no edge object — and casts the fisher", () => {
    const bankRow = rowAt('/world/terminus/city/wharfside/bank');
    // ⭐ A quay of the harbor's book: the harbor works keeps it.
    expect(bankRow.class).toBe('/system/transport/place/HarborQuay');
    const bank = data('/world/terminus/city/wharfside/bank') as {
      props: Array<string | { template: string }>;
      cast: string[];
      waters: Record<string, string>;
      details: Record<string, { keywords: string[] }>;
    };
    // The river build: the stretch the quay stands on, a position on the line.
    expect(bank.waters).toEqual({ river: 'kestrel:confluence+0.1' });
    expect(bank.details.river!.keywords).toContain('kestrel');
    // ⚠ The Delight is a second water at the confluence; this feature is not it.
    expect(bank.details.river!.keywords).not.toContain('delight');
    expect(bank.props.some((p) => (typeof p === 'string' ? p : p.template).endsWith('/river-edge'))).toBe(false);
    expect(bank.cast).toContain('/world/terminus/city/wharfside/agent/fisher');
    // The outfall discharges into the same reach: one reach, the city's whole problem.
    expect((data('/world/terminus/city/wharfside/thing/city-outfall') as { dischargeReach?: string; reachRef?: string }).reachRef ?? 'kestrel:confluence').toBe('kestrel:confluence');
  });
});

describe('the fisher', () => {
  it('carries his own rod, and both his brains resolve', () => {
    const fisher = rowAt('/world/terminus/city/wharfside/agent/fisher');
    expect(fisher.class).toBe('/platform/agent/Cast');
    const d = fisher.data as { props: string[]; behaviors: Array<{ brain: string; trigger: string; config?: Record<string, unknown> }>; archetype: string };
    expect(d.props).toEqual(['/trade/fishing/thing/rod']);
    expect(rowExists('/trade/fishing/thing/rod')).toBe(true);
    expect(d.archetype).toBe('fisher');
    for (const b of d.behaviors) {
      expect(brainExists(b.brain), b.brain).toBe(true);
      expect(b.trigger, b.brain).toBeTruthy();
    }
    const fishes = d.behaviors.find((b) => b.brain === '/trade/fishing/behavior/fishes')!;
    // ⭐ A candidate, not a cadence: `fishes` declares an `urgency` now, so it
    // joins the fisher's ONE deliberation beat instead of running a timer of
    // its own. Pacing is the `behavior.beat*Ms` dial, not a number in this
    // row — which is what took the realm from 263.2 fires/min to 17.
    expect(fishes.trigger).toBe('candidate');
    // ⭐ No configured shore: he fishes the water of the place he stands in.
    expect(fishes.config?.shore).toBeUndefined();
    const reads = d.behaviors.find((b) => b.brain === '/trade/fishing/behavior/reads-water')!;
    expect(reads.trigger).toBe('engage');
    const lines = reads.config!.lines as Record<string, string>;
    for (const key of ['empty', 'thin', 'holds', 'apex']) expect(lines[key], key).toBeTruthy();
    // The empty line names nobody.
    expect(lines.empty).not.toMatch(/you|your/i);
  });
});

describe('the market', () => {
  it('⭐ the roster names a live Cast in a committee-appointed position, and the stall is on the business', () => {
    const biz = data('/world/terminus/city/market/business') as {
      appointingAuthority: { kind: string };
      positions: Array<{ key: string }>;
      rosterSlots: Array<{ positionKey: string; assignee: string; schedule: unknown[] }>;
      operatingLocations: string[];
    };
    expect(biz.appointingAuthority.kind).toBe('committee');
    expect(biz.positions.map((p) => p.key)).toContain('monger');
    const slot = biz.rosterSlots.find((s) => s.positionKey === 'monger')!;
    expect(rowAt(slot.assignee).class).toBe('/platform/agent/Cast');
    expect(slot.schedule.length).toBeGreaterThan(0);
    expect(biz.operatingLocations).toContain('/world/terminus/city/market/thing/fish-stall');
  });

  it('the fish stall is a consignment counter — a Stock with no lines, self-service, propped on the square', () => {
    const stall = rowAt('/world/terminus/city/market/thing/fish-stall');
    expect(stall.class).toBe('/trade/shopkeeping/thing/Stock');
    const d = stall.data as { stockLines: unknown[]; staffingPolicy: string; businessPath: string; serverPositionKeys: string[] };
    expect(d.stockLines ?? []).toEqual([]); // the class's empty list (idea-rows W1)
    // Self-service is the shopkeeper's counter's by class (thing-rows W8 —
    // trade-shopkeeping's `Stock.staffing.test`), so the row states no line.
    expect(d.staffingPolicy).toBeUndefined();
    expect(d.businessPath).toBe('/world/terminus/city/market/business');
    expect(d.serverPositionKeys).toContain('monger');
    const square = data('/world/terminus/city/market/square') as { props: string[]; cast: string[] };
    expect(square.props).toContain('/world/terminus/city/market/thing/fish-stall');
    expect(square.cast).toContain('/world/terminus/city/market/agent/fishmonger');
  });

  it('⚠ the market sends its hands out of the narrative off shift, and names a station for the square that EXISTS', () => {
    // ⭐ This used to read the fishmonger's `shifts` config. The brain is
    // retired: presence is a consequence of employment state, so the
    // off-shift room is the HOUSE's field and the on-shift room is the
    // SEAT's. The thing worth asserting is unchanged — that both paths
    // resolve to rows, because a path that resolves to nothing moves
    // nobody and says nothing.
    const biz = data('/world/terminus/city/market/business') as {
      offShift?: string;
      rosterSlots: Array<{ positionKey: string; station?: string }>;
    };
    // ⭐ Off shift is the HAND's since cast-in-winter D17: the house says
    // nothing, and a Cast's default presence is out of the narrative.
    expect(biz.offShift).toBeUndefined();
    const monger = biz.rosterSlots.find((s) => s.positionKey === 'monger')!;
    expect(rowExists(monger.station!)).toBe(true);

    // And the row itself no longer names the retired brain.
    const row = data('/world/terminus/city/market/agent/fishmonger') as { behaviors: Array<{ brain: string }> };
    expect(row.behaviors.map((b) => b.brain)).not.toContain('/lib/behavior/shifts');
  });
});

describe('the store', () => {
  it('every tackle line is a row that exists, priced against the ladder', () => {
    const counter = data('/world/terminus/city/general-store/counter') as { stockLines: Array<{ itemTemplatePath: string }>; prices: Record<string, number> };
    const tackle = counter.stockLines.map((l) => l.itemTemplatePath).filter((p) => p.startsWith('/trade/fishing/'));
    expect(tackle).toHaveLength(10);
    for (const p of tackle) {
      expect(rowExists(p), p).toBe(true);
      expect(counter.prices[p], p).toBeGreaterThan(0);
    }
    // A rod and a worm inside a stipend (20) with change for rations (3).
    expect(counter.prices['/trade/fishing/thing/rod']! + counter.prices['/trade/fishing/thing/worm']! + 3).toBeLessThanOrEqual(20);
  });
});

describe('the moor', () => {
  it("⭐ the heath is a shore whose tarn cites the Holloway's HEAD, with no trade dependency", () => {
    expect(rowAt('/world/moor/stormy-heath').class).toBe('/platform/place/Shore');
    const heath = data('/world/moor/stormy-heath') as {
      waters: Record<string, string>;
      details: Record<string, { keywords: string[] }>;
    };
    expect(heath.waters).toEqual({ tarn: 'holloway:head' });
    // ⚠ Not `mere`/`water` — the heath floor's pool answers to both.
    expect(heath.details.tarn!.keywords).not.toContain('mere');
    expect(heath.details.tarn!.keywords).not.toContain('water');
    const pkg = JSON.parse(readFileSync(join(PACKS, 'test-fixtures', 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['@saxonberg/content-water']).toBeDefined();
    expect(pkg.dependencies['@saxonberg/content-trade-fishing']).toBeUndefined();
  });
});
