/**
 * What the lounge can be read by, over the shipped rows: its own dim light, what comes
 * through the bar's doorway and the kitchen's beyond it, and the floor and the table that
 * stand in every room of it. The owner's rule (lounge-slate § Kinds of room): dim, but
 * nobody in it should be unable to read a page.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { templateRows } from '../../../../../scripts/pack-roots';
import LoungeWarren from '../idea/LoungeWarren';
import { AppSettings } from '../../../lib/config/AppSettings';
import { VisionModality } from '../../../platform/idea/modalities/VisionModality';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../../api/stuff';
import { Light, REQUIRED_BAND_FOR_DETAIL } from '../../../lib/perception/Light';
import { Document } from '../../../lib/persistence/Document';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type Place from '../../../lib/stuff/Place';
import { installV1QuantityMarshallers, installV1QuantityTagTables } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installStore, LOUNGE, SIDE_ROOM, type Doc } from './lounge-fixtures';

type Room = Stuff & Container & Place;
const shipped = templateRows();
const KITCHEN = '/world/lounge/place/kitchen';
const TABLE = '/world/lounge/thing/brass-table';
const CUSHIONS = '/world/lounge/thing/floor/cushioned-floor';

/** The row at `path` and the kinds it extends, as they ship, with `over` laid on its own data. */
function row(path: string, over: Record<string, unknown> = {}): Doc[] {
  const raw = shipped.get(path)?.raw as { extends?: string; data?: Record<string, unknown> } | undefined;
  if (raw === undefined) throw new Error(`no row ships at ${path}`);
  return [{ ...raw, path, data: { ...raw.data, ...over } } as Doc, ...(raw.extends !== undefined ? row(raw.extends) : [])];
}
/** A room with its lights and its ways, and nothing it is furnished with. */
const bare = (path: string): Doc[] => row(path).map((d) => ({ ...d, data: { ...d.data, props: [], cast: [] } }));

/** Every lamp and sign the rooms next door hang. */
const lampsOf = (path: string): string[] =>
  ((shipped.get(path)!.raw.data as { adornments: Array<{ template: string }> }).adornments).map((a) => a.template);

const luxIn = (room: Room): number => makeStuff(() => new VisionModality()).signalAt(room).intensity.rawValue();

describe('the light in the lounge', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    const docs = [
      ...row(LoungeWarren.ZONE_PATH),
      ...row(LoungeWarren.WARREN_PATH, { props: [] }),
      ...row(LOUNGE, { props: [] }),
      ...row(SIDE_ROOM),
      ...bare(LoungeWarren.BAR_PATH),
      ...bare(KITCHEN),
      ...bare(LoungeWarren.RESTROOM_PATH),
      ...[LoungeWarren.BAR_PATH, KITCHEN, LoungeWarren.RESTROOM_PATH].flatMap(lampsOf).flatMap((p) => row(p)),
      ...row(TABLE),
      ...row(CUSHIONS),
    ];
    installStore([...new Map(docs.map((d) => [d.path, d])).values()]);
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    await AppSettings.warm();
  });
  afterEach(() => {
    AppSettings._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐⭐ print can be read in the main room and in a side room; both have the cushions and the table', async () => {
    const warren = await StuffApi.singleton<LoungeWarren>(LoungeWarren.WARREN_PATH);
    const main = (await warren.getHost()) as unknown as Room;
    // The kitchen is two places away and nobody has gone there: its 10 are not
    // here yet, and a page can be read without them.
    expect(Math.round(luxIn(main))).toBe(65);
    expect(Light.bandFor(luxIn(main))).toBe(REQUIRED_BAND_FOR_DETAIL.fine);
    await StuffApi.singleton(KITCHEN);
    const alone = luxIn(main);
    const side = (await (warren as unknown as { spawnMember(): Promise<Room> }).spawnMember()) as Room;
    // 25 of its own, 40 of the bar's and 10 of the kitchen's; a side room has its own and the main room's 65.
    expect([alone, luxIn(main), luxIn(side)].map(Math.round)).toEqual([75, 75, 90]);
    expect([main, side].map((r) => r.getTemplatePath())).toEqual([LOUNGE, SIDE_ROOM]);
    // Print is fine detail, which wants 60.
    for (const room of [main, side]) expect(Light.bandFor(luxIn(room))).toBe(REQUIRED_BAND_FOR_DETAIL.fine);
    for (const room of [main, side]) {
      expect(room.getFloor()?.getTemplatePath()).toBe(CUSHIONS);
      expect(room.getContents().filter((t) => t.getTemplatePath() === TABLE)).toHaveLength(1);
    }
  });
});
