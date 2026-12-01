/**
 * HostFilter — the host's slur list (moderation-go-live D12). ⛔ Invented
 * tokens only: `zorp` and `blarg` stand in for the list; no slur is
 * committed to this repository.
 */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { HostFilter } from '../HostFilter';

const filter = new HostFilter(['# the test list', 'zorp', '', 'blarg']);

describe('HostFilter', () => {
  it('matches a listed word as a whole word, in any case', () => {
    expect(filter.refuses('you zorp')).toBe(true);
    expect(filter.refuses('ZORP!')).toBe(true);
    expect(filter.refuses('well, blarg.')).toBe(true);
    expect(filter.matchOf('a fine day')).toBeNull();
  });

  it('⭐ never a substring — the Scunthorpe case passes', () => {
    expect(filter.refuses('I live in Scunzorpe')).toBe(false);
    expect(filter.refuses('zorpish')).toBe(false);
    expect(filter.refuses('blargon')).toBe(false);
  });

  it('spaced letters are joined', () => {
    expect(filter.refuses('z o r p')).toBe(true);
    expect(filter.refuses('you z o r p, really')).toBe(true);
    expect(filter.refuses('a b c')).toBe(false);
  });

  it('symbols inside a word are read through', () => {
    expect(filter.refuses('z.o.r.p')).toBe(true);
    expect(filter.refuses('zo-rp')).toBe(true);
    expect(filter.refuses('z_o_r_p')).toBe(true);
  });

  it('look-alike letters and stand-ins are folded', () => {
    expect(filter.refuses('zоrp')).toBe(true); // Cyrillic о
    expect(filter.refuses('zοrp')).toBe(true); // Greek ο
    expect(filter.refuses('z0rp')).toBe(true);
    expect(filter.refuses('bl@rg')).toBe(true);
    expect(filter.refuses('ｚｏｒｐ')).toBe(true); // fullwidth
    expect(filter.refuses('zo\u200Brp')).toBe(true); // zero-width space
    expect(filter.refuses('zo\u0301rp')).toBe(true); // a combining accent
    expect(filter.refuses('zoorrp')).toBe(true); // a doubled letter
  });

  it('a number is not a word', () => {
    expect(new HostFilter(['oie']).refuses('call 013')).toBe(false);
  });

  it('an empty list refuses nothing', () => {
    const empty = new HostFilter([]);
    expect(empty.size()).toBe(0);
    expect(empty.refuses('zorp')).toBe(false);
  });
});
