/**
 * Species intrinsic conferral (Step 3.3) — the innate leg.
 *
 * `getActiveMixins` / `collectAugmentConferralNames` union conferral
 * names from BOTH slot augments AND the actor's species, so a gated
 * mixin is active when composed AND (an augment confers it OR the
 * species confers it). A born-attuned species activates `AetherMixin`
 * with no implant; an ordinary species stays inert.
 */

import "../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { MixinApi } from '../mixin';
import { AetherMixin } from '../../lib/message/Aether';
import { AugmentMixin } from '../../lib/augmentation/Augment';
import { SlottedMixin } from '../../lib/slot/Slotted';
import { SlottableMixin } from '../../lib/slot/Slottable';
import Good from '../../lib/stuff/Good';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { OrganismMixin } from '../../lib/species/Organism';
import Species from '../../lib/species/Species';

// ⭐ A real species row, conferring `innate` (species W1: the conferral leg
// narrows the actor by `MixinApi.isOrganism` and reads the species base —
// no structural double).
let seq = 0;
function citing<T extends { _speciesPath: string | null }>(actor: T, innate: string[]): T {
  const path = `/nature/idea/species/_test/innate-${(seq += 1)}`;
  makeStuffAtPath(() => {
    const s = new Species();
    s.setInnateMixins(innate);
    return s;
  }, path);
  actor._speciesPath = path;
  return actor;
}

// Attuned-by-species: composes the gated AetherMixin, species confers it.
class BornAttuned extends OrganismMixin(AetherMixin(Good)) {}

// Ordinary: composes the gated AetherMixin, species confers nothing.
class Ordinary extends OrganismMixin(AetherMixin(Good)) {}

// An aether-conferring augment for the union case (Slottable so it can
// occupy a slot).
class AetherAug extends AugmentMixin(SlottableMixin(Good)) {
  override confers(): readonly string[] {
    return ['AetherMixin'];
  }
}

// Both an augment slot AND a conferring species.
class UnionActor extends OrganismMixin(SlottedMixin(AetherMixin(Good))) {
  override staticSlots = [
    { name: 'cranial', accepts: 'SlottableMixin' as const },
  ];
}

describe('species intrinsic conferral', () => {
  it('a born-attuned species activates AetherMixin with no implant', () => {
    const actor = citing(makeStuff(() => new BornAttuned()), ['AetherMixin']);
    expect(MixinApi.isActive(actor, 'AetherMixin')).toBe(true);
  });

  it('an ordinary species leaves the gated mixin inert', () => {
    const actor = citing(makeStuff(() => new Ordinary()), []);
    expect(MixinApi.isActive(actor, 'AetherMixin')).toBe(false);
  });

  it('augment ⊕ species conferral is idempotent (still active)', () => {
    const actor = citing(makeStuff(() => new UnionActor()), ['AetherMixin']);
    const aug = makeStuff(() => new AetherAug());
    actor.occupy(aug, 'cranial');
    expect(MixinApi.isActive(actor, 'AetherMixin')).toBe(true);
  });
});
