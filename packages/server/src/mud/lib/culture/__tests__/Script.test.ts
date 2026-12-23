/**
 * Script — a symbol system: named to a non-reader only when `described`.
 */
import { describe, it, expect } from 'vitest';
import { Script } from '../Script';

describe('Script', () => {
  it('reads tally script: described, a culture, a citation', () => {
    const s = new Script(
      { name: 'tally script', described: 'carved tally script', culture: '/culture/ninefold-hold/cultures/ninefold-hold', expresses: 'conditions.scarce.light' },
      '/culture/ninefold-hold/scripts/tally',
    );
    expect(s.described).toBe('carved tally script');
    expect(s.common).toBe(false);
    expect(s.expresses).toBe('conditions.scarce.light');
  });

  it('braille carries no description: it cannot be named', () => {
    expect(new Script({ name: 'braille' }, '/platform/scripts/braille').described).toBeNull();
  });

  it('refuses a script with no name, a non-path culture or a non-boolean common', () => {
    expect(() => new Script({}, '/s')).toThrow(/'name' is required/);
    expect(() => new Script({ name: 'x', culture: 'hold' }, '/s')).toThrow(/absolute path/);
    expect(() => new Script({ name: 'x', common: 'yes' }, '/s')).toThrow(/true or false/);
  });
});
