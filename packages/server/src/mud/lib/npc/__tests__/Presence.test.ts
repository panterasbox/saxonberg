/**
 * Presence (cast-in-winter D17) — one declaration on the NPC, over the
 * rung's default; a typo throws rather than reading as the default.
 */
import { describe, it, expect } from 'vitest';
import { Presence } from '../Presence';

const CAST = Presence.of('watched', 'out');
const ROLE = Presence.of('role', 'out');

describe('Presence', () => {
  it('nothing authored is the rung’s own', () => {
    expect(Presence.parse(null, CAST)).toBe(CAST);
    expect(Presence.parse(undefined, ROLE).isRole()).toBe(true);
  });

  it('the short form names `as`; the long form both', () => {
    expect(Presence.parse('live', CAST).isLive()).toBe(true);
    expect(Presence.parse('live', CAST).staysOffShift()).toBe(true);
    const home = Presence.parse({ offShift: '/world/x/place/cottage' }, CAST);
    expect(home.as).toBe('watched');
    expect(home.home()).toBe('/world/x/place/cottage');
    expect(Presence.parse({ offShift: 'here' }, CAST).staysOffShift()).toBe(true);
    expect(CAST.home()).toBeNull();
    expect(CAST.staysOffShift()).toBe(false);
  });

  it('⚠ a typo throws; a role has no home', () => {
    expect(() => Presence.parse('alive', CAST)).toThrow(/live/);
    expect(() => Presence.parse({ as: 'role', offShift: '/world/x/home' }, CAST)).toThrow(/role has no home/);
    expect(() => Presence.parse({ shift: 'out' }, CAST)).toThrow(/unknown key/);
    expect(() => Presence.parse({ offShift: '' }, CAST)).toThrow(/offShift/);
  });

  it('round-trips its authored form', () => {
    expect(Presence.parse('watched', CAST).serialize()).toBe('watched');
    expect(Presence.parse({ offShift: 'here' }, CAST).serialize()).toEqual({ as: 'watched', offShift: 'here' });
  });
});
