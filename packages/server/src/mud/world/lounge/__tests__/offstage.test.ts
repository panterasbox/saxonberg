/**
 * The lounge parks its cast off-shift — now as **one fact on the house**.
 *
 * ⭐ Until the agent-coordination build this was four cast rows each
 * repeating `offstage: /world/lounge/place/offstage` inside a `shifts`
 * brain's config, plus a 30-second poll per person to notice an hourly
 * flip. Presence is a consequence of employment state, so the fact moved
 * to the employer (`offstage:` on the Business, `station:` on the seat)
 * and the move moved to the roster tick.
 *
 * What is left to assert HERE is the content: the row exists, it is an
 * `Offstage`, the house names it, and no cast row names a retired brain.
 * The behaviour is `EmploymentLogic.shiftMove.test.ts`'s.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

const VENUE = fileURLToPath(
  new URL(
    '../../../../../../content/panterasbox-lounge/content/world/lounge/',
    import.meta.url,
  ),
);

interface Spec {
  brain: string;
  trigger?: string;
}
interface Row {
  class: string;
  data: {
    name?: string;
    behaviors?: Spec[];
    operatingLocations?: string[];
    rosterSlots?: { positionKey: string; station?: string }[];
  };
}
const load = (rel: string): Row =>
  YAML.parse(readFileSync(`${VENUE}${rel}`, 'utf8')) as Row;
const cast = (): readonly (readonly [string, Row])[] =>
  readdirSync(`${VENUE}agent/`)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => [f, load(`agent/${f}`)] as const);

describe('the lounge: off shift, its cast is out of the narrative', () => {
  it('⭐ the HAND’s presence takes it out of the narrative off shift (cast-in-winter D17) — no room means "nowhere"', () => {
    // The house says nothing since cast-in-winter: a Cast's default presence is out.
    expect((load('idea/business.yaml').data as { offShift?: string }).offShift).toBeUndefined();
    expect(() => load('place/offstage.yaml')).toThrow();
  });

  it('⚠ and no cast row names a retired brain', () => {
    // `shifts` and `covers` are gone. A row still naming one would be
    // wired with a warning and then do nothing, forever — the failure
    // class `lint:idle-cadence` exists to catch.
    for (const [f, row] of cast()) {
      const brains = (row.data.behaviors ?? []).map((b) => b.brain);
      expect(brains, f).not.toContain('/lib/behavior/shifts');
      expect(brains, f).not.toContain('/lib/behavior/covers');
    }
  });

  it('every bar seat names the bar as its station — and the owner\'s, the office', () => {
    // ⭐ Every bar seat names its station (#280): the roster tick fetches a
    // hand who isn't loaded only when the on-shift slot names one, so a
    // bartender evicted off shift would otherwise never come back. Dave's
    // is the office: in the office IS on shift (owner, 2026-11-28).
    const biz = load('idea/business.yaml').data;
    // ⚠ Index 0 is the room; the bar COUNTER follows it (a sale settles at
    // the counter's path — lint:shopfronts) and is never a place to stand.
    expect(biz.operatingLocations![0]).toBe('/world/lounge/place/bar');
    expect(biz.operatingLocations!.filter((p: string) => p.includes('/place/'))).toEqual([
      '/world/lounge/place/bar',
    ]);
    for (const slot of biz.rosterSlots ?? []) {
      if (slot.positionKey === 'owner') {
        expect(slot.station).toBe('/world/lounge/place/office');
        continue;
      }
      if (slot.positionKey === 'cook') {
        expect(slot.station).toBe('/world/lounge/place/kitchen');
        continue;
      }
      expect(slot.station, slot.positionKey).toBe('/world/lounge/place/bar');
    }
  });
});
