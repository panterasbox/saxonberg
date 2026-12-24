import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { Amenities } from '../Amenity';

/**
 * ⭐ An amenity record, checked where it is read (sanitation D14; review
 * R1d): a premises' (`amenities:`) and one place's (`amenitiesAt:`) alike.
 * The walk that answers *where do you go here* is the registry's
 * (`ParcelRegistry.test.ts` § `amenityOf`).
 */
describe('Amenities (sanitation D14, R1d)', () => {
  it('an unknown need or a malformed declaration throws where it is set', () => {
    expect(() => new Amenities({ shower: 'none' })).toThrow(/not one of restroom/);
    expect(() => new Amenities({ restroom: 'nowhere' })).toThrow(/expected 'none'/);
    expect(() => new Amenities({ restroom: { elsewhere: '' } })).toThrow(/expected 'none'/);
    // ⭐ An elsewhere may point at its place (sanitation W9) — a path, nothing else.
    expect(new Amenities({ restroom: { elsewhere: 'Downstairs.', at: '/w/restroom' } }).declarationFor('restroom')).toEqual({
      elsewhere: 'Downstairs.',
      at: '/w/restroom',
    });
    expect(() => new Amenities({ restroom: { elsewhere: 'Downstairs.', at: 'restroom' } })).toThrow(/expected 'none'/);
  });

  it('⭐ a place names its way; a premises has none to name', () => {
    expect(new Amenities({ restroom: { via: 'east' } }).wayFor('restroom')).toBe('east');
    expect(new Amenities({ restroom: { via: 'east' } }).toJSON()).toEqual({ restroom: { via: 'east' } });
    expect(() => new Amenities({ restroom: { via: 'east', elsewhere: 'x' } })).toThrow(/via/);
    expect(() => new Amenities({ restroom: { via: 'east' } }, 'premises')).toThrow(/a premises has no ways/);
    expect(new Amenities({ restroom: 'none' }, 'premises').declarationFor('restroom')).toBe('none');
  });
});
