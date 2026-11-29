/** Amenities (cast-in-winter D11): one value on a house and on a town; a typo throws. */
import { describe, it, expect } from 'vitest';
import { Amenities } from '../Amenities';

describe('Amenities', () => {
  it('reads what a house gives its hands', () => {
    const a = Amenities.parse({ fire: '/x/thing/forge', fuel: 'cordwood', water: '/x/thing/butt' }, 'house');
    expect(a.get('fire')).toBe('/x/thing/forge');
    expect(a.get('fuel')).toBe('cordwood');
    expect(a.get('food')).toBeNull();
    expect(Amenities.parse(null, 'house').isEmpty()).toBe(true);
  });

  it('⚠ a town has no fire, fuel or pegs of its own; an unknown key or an empty entry throws', () => {
    expect(() => Amenities.parse({ fire: '/x' }, 'town')).toThrow(/town/);
    expect(() => Amenities.parse({ pegs: '/x' }, 'town')).toThrow(/town/);
    expect(Amenities.parse({ water: '/x/thing/standpipe' }, 'town').get('water')).toBe('/x/thing/standpipe');
    expect(() => Amenities.parse({ bed: '/x' }, 'house')).toThrow(/unknown key/);
    expect(() => Amenities.parse({ water: '' }, 'house')).toThrow(/path/);
  });
});
