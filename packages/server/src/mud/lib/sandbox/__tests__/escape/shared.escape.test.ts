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
import { Stuff } from '../../../stuff/Stuff';
import { AccessApi } from '../../../../api/access';
import { makeStuffAtPath } from '../../../security/__tests__/test-setup';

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

  it('⭐ …and only its stamp is the world\'s: whoever asked is still acting, and still inside', async () => {
    const asker = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar', '/platform/agent/Avatar/p-visitor');
    const seen: Array<Record<string, unknown>> = [];
    /** A class the visitor wrote in a home of their own, outside the circle, and named from within it. */
    class Written extends Idea {
      static boundaryRole: BoundaryRole = 'commons';
      public override async onCreate(): Promise<void> {
        await super.onCreate();
        seen.push({
          system: ExecutionContextApi.actingSystem(),
          actor: (ExecutionContextApi.getActor() as Idea | null)?.stuffId,
          scope: ExecutionContextApi.getCircleScope(),
          readsAnother: AccessApi.isReader(['/platform/agent/Avatar/p-other']),
        });
      }
    }
    vi.spyOn(StuffApi, 'clone').mockImplementation(((path: string) =>
      StuffApi.create(() => {
        const made = new Written();
        Stuff._stampTemplatePath(made, path);
        return made;
      })) as unknown as typeof StuffApi.clone);
    const asVisitor = <T>(fn: () => T): T =>
      ExecutionContextApi.runRoot(asker, 'escape', fn, { acting: { actor: asker }, circleScope: SCOPE });
    const made = await asVisitor(() => StuffApi.singleton('/home/p-visitor/written'));
    expect(made.getCircleScope(), 'the world\'s one instance').toBeNull();
    // A caller's own factory gets no more.
    const sync = asVisitor(() =>
      StuffApi.singletonSync('/test/theirs', () => {
        seen.push({
          system: ExecutionContextApi.actingSystem(),
          actor: (ExecutionContextApi.getActor() as Idea | null)?.stuffId,
          scope: ExecutionContextApi.getCircleScope(),
          readsAnother: AccessApi.isReader(['/platform/agent/Avatar/p-other']),
        });
        return new Ledger();
      }),
    );
    expect(sync.getCircleScope()).toBeNull();
    const theirs = { system: null, actor: asker.stuffId, scope: SCOPE, readsAnother: false };
    expect(seen).toEqual([theirs, theirs]);
  });

  it('⛔ one the boundary keeps from a circle is not made there: nothing stands, and the field makes it', async () => {
    class Meter extends Idea {
      public override async onCreate(): Promise<void> {
        await super.onCreate();
      }
    }
    vi.spyOn(StuffApi, 'clone').mockImplementation(((path: string) =>
      StuffApi.create(() => {
        const made = new Meter();
        Stuff._stampTemplatePath(made, path);
        return made;
      })) as unknown as typeof StuffApi.clone);
    await expect(within(() => StuffApi.singleton('/test/meter'))).rejects.toThrow(SecurityError);
    expect(StuffApi.findByTemplatePath('/test/meter')).toBeUndefined();
    expect((await StuffApi.singleton('/test/meter')).getCircleScope()).toBeNull();
  });

  it('a singleton of the circle\'s own path is the circle\'s', () => {
    const mine = within(() => StuffApi.singletonSync(`${SCOPE}/ledger`, () => new Ledger()));
    expect(mine.getCircleScope()).toBe(SCOPE);
    expect(() => mine.add()).toThrow(SecurityError);
    within(() => expect(mine.add()).toBe(1));
  });
});
