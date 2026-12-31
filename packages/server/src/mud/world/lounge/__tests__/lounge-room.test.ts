/**
 * What the lounge says of itself :
 * the owner's words, in the rows every lounge room is a clone of.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

const LOUNGE = fileURLToPath(new URL('../../../../../../content/panterasbox-lounge/content/world/lounge/', import.meta.url));
const row = (rel: string): { class?: string; data: Record<string, unknown> } => YAML.parse(readFileSync(`${LOUNGE}${rel}`, 'utf8'));

describe('the lounge room', () => {
  it('⭐ the lounge’s own rows say the approved words', () => {
    const laid = row('thing/floor/cushioned-floor.yaml');
    expect(laid.class).toBe('/platform/thing/CushionedFloor');
    const floor = laid.data;
    expect(floor).toMatchObject({ shortDescription: 'cushions', restQuality: 1.4 });
    expect(floor.longDescription).toBe('Fans, chevrons and sunbursts, no two from the same place. They are deep enough to sleep on.');
    expect(row('thing/brass-table.yaml').data.longDescription).toBe('Brass, knee-high and wide enough for a pizza.');
    // ⭐ The floor and the table are every room's: stated once, on the kind both rows extend.
    const every = row('place/kind/lounge-room.yaml').data;
    expect(every.floor).toEqual({ template: '/world/lounge/thing/floor/cushioned-floor' });
    expect(every.props).toEqual(['/world/lounge/thing/brass-table']);
    const said =
      'A low-ceilinged room with no furniture to speak of, because the floor is the furniture: rugs laid over rugs, sharp ' +
      'geometric patterns beside faded ones, and floor cushions stitched with fans, brought from everywhere by whoever passed ' +
      'through. In the middle stands one low brass table. Someone has taped up a hand-lettered sign that just reads BE NICE.\n\n' +
      "A doorway north opens onto the warm light of Dave's Bar. Stairs lead down to the restroom.\n";
    expect(row('place/side-room.yaml').data).toEqual({ longDescription: said });
    expect(row('place/lounge.yaml').data).toEqual({
      longDescription: `${said}\nA small bookshelf leans against the wall with two books on it.\n`,
      props: ['/world/lounge/thing/bookshelf/main-room'],
    });
  });

  it('a table there is laid for sharing, by the house rules', () => {
    const law = YAML.parse(readFileSync(`${LOUNGE}../../law/house-rules.yaml`, 'utf8'));
    const rules = law.articles.flatMap((a: { provisions: { norm?: { setting?: string; at: string } }[] }) => a.provisions);
    expect(rules.flatMap((r: { norm?: { setting?: string } }) => (r.norm?.setting ? [r.norm] : []))).toEqual([
      { setting: 'shared', at: '/world/lounge/place/lounge' },
      { setting: 'shared', at: '/world/lounge/place/side-room' },
    ]);
  });
});
