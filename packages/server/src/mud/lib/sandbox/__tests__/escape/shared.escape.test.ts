/**
 * Escape battery — SHARED OBJECTS: what a circle may ask of the world's one
 * copy of a thing (sweep-2 review, #378).
 *
 *  - reference data answers in a circle, and a live object it hands back is
 *    still guarded by its own stamp: a catalogue is no way out;
 *  - a singleton first asked for inside a circle is not the circle's: stamped
 *    so, it was refused to everybody in the field until a restart.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { StuffApi } from '../../../../api/stuff';
import { SecurityError } from '../../../security/errors';
import type { BoundaryRole } from '../../../security/BoundaryRole';
import { Idea } from '../../../stuff/Idea';

const SCOPE = '/home/shared-tester';
const within = <T>(fn: () => T): T =>
  ExecutionContextApi.runRoot(null, 'escape', fn, { acting: { boundary: 'test' }, circleScope: SCOPE });

/** Something live, standing in the world. */
class Ledger extends Idea {
  private total = 0;
  public add(): number { return ++this.total; }
}
/** A roster that says it is reference data, and hands back something live. */
class Roster extends Idea {
  static boundaryRole: BoundaryRole = 'commons';
  constructor(private readonly live: Ledger) { super(); }
  public nameOf(): string { return 'the ledger'; }
  public find(): Ledger { return this.live; }
}

beforeEach(() => StuffApi.clearAll());
afterEach(() => {
  ExecutionContextApi._clearForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('sandbox-escape: shared objects', () => {
  it('⭐ reference data answers a circle; the live thing it hands back does not', () => {
    const ledger = StuffApi.singletonSync('/test/ledger', () => new Ledger());
    const roster = StuffApi.singletonSync('/test/roster', () => new Roster(ledger));
    within(() => {
      expect(roster.nameOf()).toBe('the ledger');
      expect(() => roster.find().add()).toThrow(SecurityError);
    });
    expect(ledger.add(), 'nothing was added from inside').toBe(1);
  });

  it('⭐ a singleton first asked for in a circle is the world\'s: the field may use it, the circle may not', () => {
    const ledger = within(() => StuffApi.singletonSync('/test/ledger', () => new Ledger()));
    expect(ledger.getCircleScope()).toBeNull();
    expect(ledger.add()).toBe(1);
    within(() => expect(() => ledger.add()).toThrow(SecurityError));
  });

  it('a singleton of the circle\'s own path is the circle\'s', () => {
    const mine = within(() => StuffApi.singletonSync(`${SCOPE}/ledger`, () => new Ledger()));
    expect(mine.getCircleScope()).toBe(SCOPE);
    expect(() => mine.add()).toThrow(SecurityError);
    within(() => expect(mine.add()).toBe(1));
  });
});
