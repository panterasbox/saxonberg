/**
 * ⭐ The colorman's and the house painter (paint D20), as rows: `painter`
 * names the house painter (the boat's line is a bow line); the
 * cottage is a building whose landing is the towpath; the round's stations
 * are where buildings meet the weather.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { rowFile, packFiles } from '@saxonberg/server/pack-roots';

const TERMINUS = '/world/terminus';

function rowsUnder(folder: string): { data: Record<string, unknown> }[] {
  return packFiles()
    .filter((f) => f.tree === 'content' && f.address.startsWith(`${folder}/`))
    .map((f) => ({ data: ((parse(readFileSync(f.file, 'utf8')) ?? {}) as { data?: Record<string, unknown> }).data ?? {} }));
}

describe('the colorman and the house painter', () => {
  it('"painter" names the house painter, and the boat\'s line is a bow line', () => {
    const tam = rowsUnder(`${TERMINUS}/city/wharfside/colorman/agent`).find((r) => r.data.name === 'Tam Rook')!;
    expect(tam.data.keywords).toContain('painter');
  });

  it('the house painter paints through the brain, with a brush and a pot', () => {
    const tam = rowsUnder(`${TERMINUS}/city/wharfside/colorman/agent`).find((r) => r.data.name === 'Tam Rook')!;
    // ⭐ Painting is the housepainter SEAT's work (agent-taxonomy W5).
    const round = parse(readFileSync(rowFile(`${TERMINUS}/city/wharfside/colorman/idea/painters-round`), 'utf8')).data;
    const seat = (round.positions as { key: string; duties?: { brain: string }[] }[]).find((p) => p.key === 'housepainter');
    expect(seat?.duties?.map((b) => b.brain)).toContain('/trade/painting/behavior/paints');
    expect(tam.data.props).toEqual(expect.arrayContaining(['/trade/painting/thing/brush', '/trade/painting/thing/ochre-oil-paint']));
  });

  it('the cottage is a limewashed building entered from the towpath', () => {
    const s = parse(readFileSync(rowFile(`${TERMINUS}/city/wharfside/cottage/structure`), 'utf8')).data;
    expect(s.extent).toBe('/world/terminus/city/wharfside/cottage');
    expect(s.coats.outside[0].material).toMatch(/milk-of-lime$/);
    const towpath = parse(readFileSync(rowFile(`${TERMINUS}/country/valley-road/towpath`), 'utf8')).data;
    expect(towpath.exits.door.destination).toBe('/world/terminus/city/wharfside/cottage/place/room');
  });
});
