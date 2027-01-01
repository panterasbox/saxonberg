/**
 * ⭐ Where the diver's gear is worn (thing-rows D17): the lead boots cover
 * the FEET (they claimed the legs, so a pair of trousers and the boots
 * fought for one slot), and the weight belt sits at the WAIST (it claimed
 * the torso, so it fought the dress). Each now extends the commons garment
 * kind for where it is worn, and states nothing about the slot itself.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { rowFile } from '@saxonberg/server/pack-roots';

interface Row {
  class?: string;
  extends?: string;
  data?: Record<string, unknown>;
}

/** A row's effective data: its parent's, then its own on top (one level is all these have). */
function resolved(path: string): Row {
  const row = parse(readFileSync(rowFile(path), 'utf8')) as Row;
  if (!row.extends) return row;
  const parent = resolved(row.extends);
  return { class: row.class ?? parent.class, data: { ...parent.data, ...row.data } };
}

const BIPED = '/nature/idea/species/BodyPlan/biped';
const claims = (path: string): unknown =>
  (resolved(path).data?.slotClaims as Record<string, unknown> | undefined)?.[BIPED];

describe("the diver's gear is worn where it goes", () => {
  it('⭐ the boots cover the feet', () => {
    expect(claims('/trade/diving/thing/boots')).toEqual(['feet']);
  });

  it('⭐ the weight belt sits at the waist — and hangs nothing (it is ballast)', () => {
    expect(claims('/trade/diving/thing/weight-belt')).toEqual(['waist']);
    expect(resolved('/trade/diving/thing/weight-belt').data?.placements).toBeUndefined();
  });

  it('both are garments, by their kinds', () => {
    for (const p of ['/trade/diving/thing/boots', '/trade/diving/thing/weight-belt']) {
      expect(resolved(p).class).toBe('/platform/thing/equipment/Garment');
    }
  });
});
