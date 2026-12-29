/**
 * Shared in-memory domain store + helpers for the lounge integration
 * tests. Not a `.test.ts` — imported by the suites.
 */

import { TemplatePaths } from '../../../lib/paths';
import LoungeWarren from '../idea/LoungeWarren';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { HasInteractiveMixin } from '../../../lib/connection/HasInteractive';
import { Idea } from '../../../lib/stuff/Idea';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';

import {
  installStore,
  type Doc,
} from '../../../lib/persistence/__tests__/backend-store';
export { installStore, type Doc };

const PH = TemplateApplier.templatePath;

/** The lounge's two kinds of room: the one that opens first, and a side room. */
export const LOUNGE = '/world/lounge/place/lounge';
export const SIDE_ROOM = '/world/lounge/place/side-room';

/** The baseline lounge + campus templates every lounge suite needs; `warren` is more of the warren's row. */
export function loungeDocs(extra: Doc[] = [], warren: Record<string, unknown> = {}): Doc[] {
  return [
    { path: PH, class: PH, data: {} },
    {
      path: LoungeWarren.WARREN_PATH,
      class: '/world/lounge/idea/LoungeWarren',
      data: { roomKinds: [LOUNGE, SIDE_ROOM], ...warren },
    },
    {
      path: LOUNGE,
      class: '/world/lounge/place/Lounge',
      data: { warren: LoungeWarren.WARREN_PATH, shortDescription: 'the lounge' },
    },
    {
      path: SIDE_ROOM,
      class: '/world/lounge/place/Lounge',
      data: { warren: LoungeWarren.WARREN_PATH, shortDescription: 'the lounge' },
    },
    {
      path: LoungeWarren.BAR_PATH,
      class: '/world/lounge/place/Bar',
      data: { shortDescription: "Dave's Bar" },
    },
    // The restroom the host's stairs lead down to (sanitation D23) — a plain
    // hall here; the pack's row is a kept room.
    {
      path: LoungeWarren.RESTROOM_PATH,
      class: '/platform/place/Hall',
      data: { shortDescription: 'restroom' },
    },
    // ⭐ The default floor. Since the ground build every Location mints one
    // at `onCreate`, so every fixture world that clones a room needs
    // this row — without it `ensureFloor` warns and continues (deliberate:
    // a floorless room is a degradation, a world that will not boot is
    // not), and any assertion about sitting down quietly measures nothing.
    {
      path: TemplatePaths.defaultFloor,
      class: '/platform/thing/Floor',
      data: {
        shortDescription: 'featureless plain floor',
        keywords: ['floor', 'ground', 'featureless', 'plain', 'underfoot'],
        longDescription: 'A featureless plain floor.',
        surfaceBulk: true,
      },
    },
    ...extra,
  ];
}

/** A countable arrival: HasInteractive + Containable, nothing else. */
export class TestArrival extends HasInteractiveMixin(ContainableMixin(Idea)) {}
export function arrival(): TestArrival {
  return makeStuff(() => new TestArrival());
}

/** Let fire-and-forget async (bud clone, microtask reconcile) settle. */
export const flush = (ms = 40): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));
