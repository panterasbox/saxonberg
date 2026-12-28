/**
 * A pot somebody is filling is not empty, though no pour stands in it yet: the
 * vessel cannot know (`Bulkable.holdsMoreThanPour`), so the pot says so.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, vi } from 'vitest';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import CookPot from '../thing/CookPot';

describe('a pot with no pour in it', () => {
  it('is empty, until something has gone in', () => {
    const pot = makeStuff(() => new CookPot());
    pot.setShortDescription('pot');
    pot.setCategory('pot');
    const look = (): string => Mml.augment('A pot.', pot as unknown as Stuff, pot as unknown as Stuff);
    expect(look()).toContain('The pot is empty.');
    vi.spyOn(pot, 'isBuildEmpty').mockReturnValue(false);
    expect(look()).not.toContain('is empty');
  });
});
