/**
 * ⭐⭐⭐ **Every residence reaches a sandbox door.**
 *
 * A circle is granted at character creation (`selfHomeOwnerOf`), and its
 * DOOR is a `SandboxCrossing` standing in a space you hold — the
 * `linkForEnterer` *owned* case, where a guest in your hall cannot
 * re-point your wardrobe at their own space. So a home that reaches no
 * crossing is a home whose tenant cannot get to the sandbox they already
 * own, and nothing anywhere would say so.
 *
 * ⚠⚠ **This is exactly the mistake it was written after.** Moving the
 * door out of a commons and into homes, three residence programmes ship
 * and only two got it: Hinkley's house (the generic bedroom archetype)
 * and the Seznick unit (its own bedroom). **The Duncan Hall dorm — the
 * FIRST home on the ladder, the one a new player actually gets — was
 * missed**, and every test still passed. A rule remembered by a person
 * across three packs is a rule that breaks on the fourth.
 *
 * ⚠ It reads the SHIPPED rows and names no locality, so it stays a
 * kernel test (`lint:test-content`): the programmes are discovered by
 * walking every pack for a `floorplan:`, never by a list here.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { templateRows } from '../../../../../scripts/pack-roots';


/** The one class a circle is entered through. */
const CROSSING = '/platform/thing/sandbox/SandboxCrossing';

/** The class a residence programme is (the residence system's holding). */
const HOLDING = '/system/residence/idea/HoldingWarren';

interface Row {
  template: string;
  cls: string;
  /** The row this one `extends:` (resolved at read), or null. */
  parent: string | null;
  data: Record<string, unknown>;
}

/** Every shipped row, keyed by template path. */
function shippedRows(): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const { path, raw } of templateRows().values()) {
    const parent = typeof raw.extends === 'string' ? raw.extends : null;
    if (typeof raw.class !== 'string' && parent === null) continue;
    out.set(path, {
      template: path,
      cls: typeof raw.class === 'string' ? raw.class : '',
      parent,
      data: (raw.data as Record<string, unknown>) ?? {},
    });
  }
  return out;
}

/** The template paths a row's `props:` names — its parent's when it names none. */
function propsOf(row: Row | undefined, rows?: Map<string, Row>): string[] {
  const raw = row?.data.props;
  if (!Array.isArray(raw)) {
    return row?.parent && rows ? propsOf(rows.get(row.parent), rows) : [];
  }
  const out: string[] = [];
  for (const p of raw) {
    if (typeof p === 'string') out.push(p);
    else if (p && typeof p === 'object') {
      const t = (p as Record<string, unknown>).template;
      if (typeof t === 'string') out.push(t);
    }
  }
  return out;
}

describe('every residence reaches its tenant’s sandbox door', () => {
  const rows = shippedRows();

  /**
   * Programmes = any HOLDING row authoring a plan (its own `extent`, no
   * blueprint row). Discovered, never listed. ⚠ A plan alone is no home
   * (the lift): a ship kind names one too, and a ship is not a
   * residence — no circle is granted aboard her.
   */
  const programmes = [...rows.values()].filter(
    (r) => typeof r.data.extent === 'string' && r.cls === HOLDING,
  );

  /** A plan's room rows: every row at or under the programme's extent. */
  const roomsOf = (prog: Row): Row[] => {
    const extent = prog.data.extent;
    if (typeof extent !== 'string') return [];
    return [...rows.values()].filter(
      (r) => r.template === extent || r.template.startsWith(`${extent}/`),
    );
  };

  it('⚠ the walk finds the shipped programmes — a scan that found none would pass', () => {
    expect(programmes.length).toBeGreaterThanOrEqual(3);
  });

  it('⭐ every plan includes a room carrying a SandboxCrossing', () => {
    const without: string[] = [];
    for (const prog of programmes) {
      const hasDoor = roomsOf(prog).some((room) =>
        propsOf(room, rows).some((p) => rows.get(p)?.cls === CROSSING),
      );
      if (!hasDoor) without.push(prog.template);
    }
    expect(
      without,
      `residence programmes whose tenant can never reach their circle:\n  ${without.join('\n  ')}`,
    ).toEqual([]);
  });
});
