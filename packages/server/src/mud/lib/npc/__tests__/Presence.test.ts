/**
 * Presence (cast-in-winter D17) — one declaration on the NPC, over the
 * rung's default; a typo throws rather than reading as the default.
 */
import { describe, it, expect } from 'vitest';
import { Presence } from '../Presence';

const CAST = new Presence('watched', 'out');
const ROLE = new Presence('role', 'out');

describe('Presence', () => {
  it('nothing authored is the rung’s own', () => {
    expect(CAST.parse(null)).toBe(CAST);
    expect(ROLE.parse(undefined).isRole()).toBe(true);
  });

  it('the short form names `as`; the long form both', () => {
    expect(CAST.parse('live').isLive()).toBe(true);
    expect(CAST.parse('live').staysOffShift()).toBe(true);
    const home = CAST.parse({ offShift: '/test/place/cottage' });
    expect(home.as).toBe('watched');
    expect(home.home()).toBe('/test/place/cottage');
    expect(CAST.parse({ offShift: 'here' }).staysOffShift()).toBe(true);
    expect(CAST.home()).toBeNull();
    expect(CAST.staysOffShift()).toBe(false);
  });

  it('⚠ a typo throws; a role has no home', () => {
    expect(() => CAST.parse('alive')).toThrow(/live/);
    expect(() => CAST.parse({ as: 'role', offShift: '/test/place/home' })).toThrow(/role has no home/);
    expect(() => CAST.parse({ shift: 'out' })).toThrow(/unknown key/);
    expect(() => CAST.parse({ offShift: '' })).toThrow(/offShift/);
  });

  it('round-trips its authored form', () => {
    expect(CAST.parse('watched').serialize()).toBe('watched');
    expect(CAST.parse({ offShift: 'here' }).serialize()).toEqual({ as: 'watched', offShift: 'here' });
  });
});
