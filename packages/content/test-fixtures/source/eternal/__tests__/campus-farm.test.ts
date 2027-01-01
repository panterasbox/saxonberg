/**
 * ⭐⭐⭐ **AC 62 — the campus farm needs ZERO pack code**, and this is
 * the test that says so.
 *
 * D33's falsifiable claim is that a locality can bind the farm and byre
 * archetypes with no TypeScript at all. If it can, the mechanism /
 * expression cut was right, and we find that out here — cheaply, on a
 * small teaching unit — long before anybody builds a valley.
 *
 * ⚠ **Failing this is a DESIGN FINDING to report, not a problem to code
 * around.** If binding an archetype ever needs `source/`, the archetype is
 * the wrong shape.
 *
 * The check is a fact about the FILES rather than about behavior,
 * deliberately: behavior can be made to work with a helper, and the
 * claim is precisely that no helper exists.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { rowFile, documentFile, packFiles } from '@saxonberg/server/pack-roots';

const FARM = '/world/terminus/eternal/campus-farm';
const FIELD = '/world/terminus/eternal/campus-field';
/** Everything shipped under the farm and its field, code included. */
const SHIPPED = packFiles().filter((f) => [FARM, FIELD].some((g) => f.address.startsWith(`${g}/`)));

describe('the campus farm', () => {
  it('⭐⭐⭐ is ENTIRELY yaml — no pack code anywhere in it (AC 62)', () => {
    expect(SHIPPED.length).toBeGreaterThan(8);
    for (const f of SHIPPED) expect(f.tree, f.rel).not.toBe('source');
  });

  it('⭐ and the classes it names belong to the TRADES and the SYSTEMS, not to this pack', () => {
    const classes = new Set<string>();
    for (const { file } of SHIPPED) {
      const doc = parse(readFileSync(file, 'utf8')) as { class?: string };
      if (doc?.class) classes.add(doc.class);
    }
    // ⭐ The field is farming's class; the ground under it is the GROUND
    // system's (`/system/ground/idea/GroundCharacter`, moved out of the
    // farming trade by the ground build — dirt is there whether or not
    // anybody is farming it); everything else is the platform's.
    expect(classes).toContain('/trade/farming/place/SingletonTract');
    expect(classes).toContain('/system/ground/idea/GroundCharacter');
    for (const cls of classes) {
      expect(
        cls.startsWith('/platform/') ||
          cls.startsWith('/trade/') ||
          cls.startsWith('/system/'),
        `unexpected class in the campus farm: ${cls}`,
      ).toBe(true);
    }
  });

  it('⭐⭐ binds BOTH archetypes — a mixed farmstead satisfies farm AND byre', () => {
    // The reason there are two archetypes rather than one: a holding
    // that only grows crops must not fail a byre slot. A mixed farm
    // answers both, which gives this unit two bindings to prove.
    const yard = parse(
      readFileSync(rowFile(`${FARM}/place/yard`), 'utf8'),
    ) as { data: { props: string[] } };
    // ⭐ The farmstead is the yard AND the home field its business works:
    // the plow lives at the field's headland (cover build), where it is
    // used, so traction is answered there.
    const field = parse(
      readFileSync(rowFile(`${FIELD}/place/home-field`), 'utf8'),
    ) as { data: { props: string[] } };
    const props = [...yard.data.props, ...field.data.props].join(' ');
    // byre: shelter, enclosure, water, feed, muck
    for (const bound of ['byre', 'yard-wall', 'trough', 'hay-barn', 'midden']) {
      expect(props).toContain(bound);
    }
    // farm: storage, water, traction, groundwork, market
    for (const bound of ['hay-barn', 'trough', 'plow', 'spade', 'handcart']) {
      expect(props).toContain(bound);
    }
  });

  it('⭐ the WATER slot is answered by a THING, and the archetype names none', () => {
    // The divergence slot's whole demonstration: this place answers with
    // a pipe from uphill; another would answer with a well or a pond,
    // and the archetype would be equally satisfied either way.
    const farm = parse(
      readFileSync(
        documentFile('/trade/farming/archetypes/farm'),
        'utf8',
      ),
    ) as { capabilities: Array<Record<string, unknown>> };
    const water = farm.capabilities.find((c) => c.key === 'water');
    expect(water).toBeDefined();
    expect(water!.default).toBeUndefined();
  });

  it('⭐⭐⭐ rung ZERO: a laborer’s post with no gate on it (AC 63)', () => {
    // No parcel, no lot, no capital, no prerequisite. You go to the farm
    // and work, and the acts you do for the wage are the same acts a
    // holder does on their own ground.
    const unit = parse(
      readFileSync(rowFile(`${FARM}/idea/farm-unit`), 'utf8'),
    ) as { data: { positions: Array<Record<string, unknown>> } };
    const post = unit.data.positions.find((p) => p.key === 'laborer');
    expect(post).toBeDefined();
    // ⭐ The gate is the ABSENCE of `requires:` — the closed vocabulary of
    // hiring criteria (trades-and-labor D10/D18). A seat that authors
    // none asks nothing of anybody, which is what rung zero means.
    expect(post!.requires).toBeUndefined();
    expect(post!.wageRate).toBeGreaterThan(0);
  });
});

/**
 * ⭐⭐ **The ground the farm sits on is AUTHORED, and the citation is
 * live.** `trade-farming` ships the `GroundCharacter` class and no dirt;
 * the venue writes the dirt. This asserts the two ends meet — the zone
 * cites a row, and the row exists — because the whole authored layer was
 * unreachable until a cold boot said so, and a broken citation is
 * silent in exactly the same way.
 */
describe('the college ground', () => {
  const read = (p: string): Record<string, unknown> =>
    parse(readFileSync(rowFile(p), 'utf8')) as Record<string, unknown>;

  it('⭐ the field\'s zone cites a ground model, and the model is shipped', () => {
    const zone = read(`${FIELD}`);
    const cited = (zone.data as Record<string, unknown>).groundCharacter;
    expect(cited).toBe('/world/terminus/eternal/campus-field/idea/ground');

    const row = read(`${FIELD}/idea/ground`);
    expect(row.class).toBe('/system/ground/idea/GroundCharacter');
  });

  it('⭐⭐ and it teaches infield/outfield — a pin near, a lean far', () => {
    const data = read(`${FIELD}/idea/ground`)
      .data as { pins: Record<string, Record<string, unknown>>; bands: unknown[] };
    const field = read(`${FIELD}/place/home-field`).data as { groundSpotX: number; groundSpotY: number };

    // The pin sits on the home field's OWN spot: the ground nearest the
    // yard is the ground two centuries of muck went on.
    const key = `${field.groundSpotX},${field.groundSpotY}`;
    expect(Object.keys(data.pins)).toContain(key);
    expect(data.pins[key]!.topsoilM).toBeGreaterThan(0.25);
    // And the far end is leaned, never pinned — it is the ground the
    // seed dealt, wearing its neglect.
    expect(data.bands.length).toBeGreaterThanOrEqual(2);
  });
});
